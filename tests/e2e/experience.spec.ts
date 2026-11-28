import { test, expect, type Page } from '@playwright/test';

/**
 * End-to-end checks against the built static site.
 *
 * These exercise the conditions that actually break cinematic sites in the
 * wild: no WebGL, reduced motion, blocked autoplay, a dead tile service, and
 * keyboard-only navigation.
 */

const BLOCK_WEBGL = `
  HTMLCanvasElement.prototype.getContext = function () { return null; };
`;

/**
 * Start the film and wait until it can actually receive input.
 *
 * `CinematicPlayer` is a dynamic import, so there is a real gap between the
 * click and the keyboard listener existing. Sending keys into that gap tested
 * nothing - a user cannot press a key before the UI exists either.
 */
async function launchFilm(page: Page) {
  await page.getByRole('button', { name: /Begin the mission/i }).click();
  await expect(page.getByRole('region', { name: /cinematic/i })).toBeVisible();
  await expect(page.locator('input[type="range"]')).toBeVisible();
}

test.describe('landing experience', () => {
  test('renders the headline and both calls to action', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/one small dog/i);
    await expect(page.getByRole('button', { name: /Begin the mission/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Scene list/i })).toBeVisible();
  });

  test('has one h1 and a sensible heading order', async ({ page }) => {
    await page.goto('/');
    expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1);
    expect(await page.getByRole('heading', { level: 2 }).count()).toBeGreaterThan(2);
  });

  test('sets social metadata for sharing', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /RoccoVision/,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    await expect(page).toHaveTitle(/RoccoVision 3D/);
  });

  test('shows the required map and data attributions', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toContainText(/OpenStreetMap/i);
    await expect(footer).toContainText(/NASA/i);
  });

  test('credits only real projects, each with a working-looking repo link', async ({ page }) => {
    await page.goto('/#credits');
    const links = page.locator('#credits a[href^="https://github.com/"]');
    expect(await links.count()).toBeGreaterThan(5);
  });

  test('never exposes a private location', async ({ page }) => {
    await page.goto('/');
    const body = (await page.locator('body').innerText()).toLowerCase();
    expect(body).toContain('not rocco');
    expect(body).not.toMatch(/\bhome address\b/);
    // The only coordinates on the page are the public Badalona reference.
    const coords = body.match(/\d{2}\.\d{4}/g) ?? [];
    for (const c of coords) expect(['41.4500', '41.45']).toContain(c);
  });
});

test.describe('accessibility', () => {
  test('exposes a working skip link as the first tab stop', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
  });

  test('is operable by keyboard alone', async ({ page }) => {
    await page.goto('/');
    // Tab to the primary CTA and activate it.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const name = await page.evaluate(
        () => document.activeElement?.textContent?.trim() ?? '',
      );
      if (/Begin the mission/i.test(name)) break;
    }
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: /cinematic/i })).toBeVisible();
  });

  test('provides a transcript of the narration', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    const transcript = page.locator('.sr-only', { hasText: 'Transcript' });
    await expect(transcript).toContainText('classified mission');
    await expect(transcript).toContainText('paid entirely in treats');
  });

  test('gives every image an alt attribute', async ({ page }) => {
    await page.goto('/');
    const images = page.locator('img');
    for (let i = 0; i < (await images.count()); i++) {
      await expect(images.nth(i)).toHaveAttribute('alt', /.+/);
    }
  });

  test('honours prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    await expect(page.getByRole('region', { name: /cinematic/i })).toBeVisible();
  });
});

test.describe('resilience', () => {
  test('falls back gracefully when WebGL is unavailable', async ({ page }) => {
    await page.addInitScript(BLOCK_WEBGL);
    await page.goto('/');
    // The headline must still render, and nothing may crash.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    await expect(page.getByRole('region', { name: /cinematic/i })).toBeVisible();
  });

  test('survives the tile service being unreachable', async ({ page }) => {
    await page.route('**tiles.openfreemap.org**', (route) => route.abort());
    await page.goto('/');
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    const player = page.getByRole('region', { name: /cinematic/i });
    await expect(player).toBeVisible();
    // Jump to the map scene; the designed fallback must hold the frame.
    await page.keyboard.press('3');
    await page.waitForTimeout(1500);
    await expect(player).toBeVisible();
  });

  test('starts muted and offers an obvious control', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    const toggle = page.getByRole('button', { name: /mute sound/i });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  test('logs no page errors during a full scene sweep', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    for (const key of ['1', '2', '3', '4', '5', '6']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(700);
    }
    expect(errors).toEqual([]);
  });
});

test.describe('player transport', () => {
  test('space toggles playback', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Begin the mission/i }).click();
    await expect(page.getByRole('button', { name: /Pause the film/i })).toBeVisible();
    await page.keyboard.press(' ');
    await expect(page.getByRole('button', { name: /Play the film/i })).toBeVisible();
  });

  test('number keys jump between scenes', async ({ page }) => {
    await page.goto('/');
    await launchFilm(page);
    await page.keyboard.press(' '); // pause so the label is stable
    await page.keyboard.press('4');
    await expect(page.locator('input[type="range"]')).toHaveAttribute('aria-label', /Meet Rocco/);
  });

  test('escape exits back to the overview', async ({ page }) => {
    await page.goto('/');
    await launchFilm(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

test.describe('deterministic render route', () => {
  test('exposes the render hook and hides the transport chrome', async ({ page }: { page: Page }) => {
    await page.goto('/render');
    await page.waitForFunction(() => (window as never as { __roccoRender?: { ready?: boolean } }).__roccoRender?.ready === true);
    await expect(page.locator('[data-transport="true"]')).toBeHidden();
  });

  test('is a pure function of the supplied timestamp', async ({ page }) => {
    await page.goto('/render');
    await page.waitForFunction(() => (window as never as { __roccoRender?: { ready?: boolean } }).__roccoRender?.ready === true);
    await page.waitForTimeout(2500);

    /**
     * Settle exactly the way `pipelines/render/capture.mjs` does: commit the
     * React update, then wait for any media seek to complete. Screenshotting
     * before the video has seeked compares a frame that is still arriving, not
     * the scene the timestamp describes.
     */
    const shoot = async (ms: number) => {
      await page.evaluate(async (m) => {
        const w = window as never as { __roccoRender: { ms: number } };
        w.__roccoRender.ms = m;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const v = document.querySelector('video');
        if (v) {
          v.pause();
          if (v.seeking) {
            await new Promise<void>((resolve) => {
              const done = () => {
                v.removeEventListener('seeked', done);
                resolve();
              };
              v.addEventListener('seeked', done);
              setTimeout(done, 1500);
            });
          }
        }
      }, ms);
      await page.waitForTimeout(1200);
      return page.screenshot();
    };

    const a = await shoot(50_500);
    const b = await shoot(12_000);
    const c = await shoot(50_500);
    // Returning to the same timestamp must reproduce the same frame.
    expect(Buffer.compare(a, c)).toBe(0);
    expect(Buffer.compare(a, b)).not.toBe(0);
  });
});

test.describe('sound', () => {
  /**
   * The audio chain was healthy and still nobody heard it. The file was
   * served, decoded and advancing; the only affordance was a `Sound off`
   * button second-from-last in the transport bar, which reads as a status
   * rather than an offer. Audio that works and goes unheard is audio that
   * does not work, so the invitation is now explicit - and tested.
   */
  test('offers an unmissable way to turn sound on', async ({ page }) => {
    await page.goto('/');
    await launchFilm(page);

    const prompt = page.getByRole('button', { name: /Turn the sound on/i });
    await expect(prompt).toBeVisible({ timeout: 5000 });

    const muted = () => page.evaluate(() => document.querySelector('audio')?.muted);
    expect(await muted()).toBe(true);

    await prompt.click();
    await expect(prompt).toBeHidden();
    expect(await muted()).toBe(false);
  });

  test('actually plays the mix once unmuted', async ({ page }) => {
    await page.goto('/');
    await launchFilm(page);
    await page.keyboard.press('m');

    /*
     * Wait for the condition, not for a duration.
     *
     * This test used to sample the element after a flat 1,200 ms wait. That
     * passed on a warm developer machine and failed on a CI runner, which has
     * to fetch 1.1 MB of audio over the network and decode it before the
     * clock can move - so `paused` was still true when the assertion ran. The
     * failure said "expected false, received true" and nothing about why,
     * which is the worst part: a timing assumption dressed up as a defect.
     *
     * Polling the real condition is both more reliable and stricter. It still
     * demands that the clock actually advances, so a decoded-but-stalled
     * element - silence, as far as a listener is concerned - still fails.
     */
    const readState = () =>
      page.evaluate(() => {
        const el = document.querySelector('audio') as HTMLAudioElement | null;
        if (!el) return null;
        return {
          muted: el.muted,
          paused: el.paused,
          currentTime: el.currentTime,
          errorCode: el.error?.code ?? null,
          readyState: el.readyState,
          networkState: el.networkState,
          src: el.currentSrc,
        };
      });

    try {
      await page.waitForFunction(
        () => {
          const el = document.querySelector('audio') as HTMLAudioElement | null;
          return Boolean(el && !el.muted && !el.paused && el.currentTime > 0.2);
        },
        undefined,
        { timeout: 20_000 },
      );
    } catch {
      // Report what the element was actually doing. A bare timeout here would
      // leave the next person guessing between "never unmuted", "404 on the
      // audio", "decode error" and "stalled network" - four different bugs.
      throw new Error(
        `Audio never started playing. Element state: ${JSON.stringify(await readState(), null, 2)}`,
      );
    }

    const state = (await readState())!;
    expect(state.muted).toBe(false);
    expect(state.paused).toBe(false);
    expect(state.errorCode).toBeNull();
    // The clock must have moved; a decoded-but-stalled element reads as silence.
    expect(state.currentTime).toBeGreaterThan(0.2);
  });

  /**
   * `currentTime > 0.2` is too weak a bar for "the audio plays".
   *
   * An element can clear it and still be silent, because 0.2 s is reachable by
   * an element that keeps being dragged back to the start. That is not
   * hypothetical: with the old unguarded drift correction, software rendering
   * and a slow audio load, the playhead oscillated between 0.0 s and 0.6 s for
   * 24 s while 301 seeks were issued and nothing was heard. The assertion
   * would have passed.
   *
   * So this one demands sustained forward progress, and keeps a cap on how
   * many times the element is seeked while it does so. A correction per frame
   * is the signature of the bug; a handful over the whole run is healthy.
   */
  test('keeps the playhead moving forward instead of re-seeking it', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __seeks: number }).__seeks = 0;
      const proto = HTMLMediaElement.prototype;
      const d = Object.getOwnPropertyDescriptor(proto, 'currentTime')!;
      Object.defineProperty(proto, 'currentTime', {
        configurable: true,
        get() {
          return d.get!.call(this);
        },
        set(v) {
          if (this.tagName === 'AUDIO') (window as unknown as { __seeks: number }).__seeks++;
          d.set!.call(this, v);
        },
      });
    });

    await page.goto('/');
    await launchFilm(page);
    await page.keyboard.press('m');

    await page.waitForFunction(
      () => {
        const el = document.querySelector('audio') as HTMLAudioElement | null;
        return Boolean(el && !el.muted && !el.paused && el.readyState >= 1);
      },
      undefined,
      { timeout: 20_000 },
    );

    const seeksBefore = await page.evaluate(
      () => (window as unknown as { __seeks: number }).__seeks,
    );
    const first = await page.evaluate(() => document.querySelector('audio')!.currentTime);
    await page.waitForTimeout(6000);
    const second = await page.evaluate(() => document.querySelector('audio')!.currentTime);
    const seeks =
      (await page.evaluate(() => (window as unknown as { __seeks: number }).__seeks)) -
      seeksBefore;

    // Six seconds of wall clock must buy at least four seconds of playhead.
    expect(
      second - first,
      `playhead went ${first.toFixed(2)}s -> ${second.toFixed(2)}s across ${seeks} seeks`,
    ).toBeGreaterThan(4);

    // One correction per animation frame would be ~360 here.
    expect(seeks, 'the element is being seek-thrashed').toBeLessThan(20);
  });

  test('does not nag once the visitor has answered', async ({ page }) => {
    await page.goto('/');
    await launchFilm(page);
    const prompt = page.getByRole('button', { name: /Turn the sound on/i });
    await expect(prompt).toBeVisible({ timeout: 5000 });

    await page.keyboard.press('m'); // unmute
    await expect(prompt).toBeHidden();
    await page.keyboard.press('m'); // mute again
    await page.waitForTimeout(1300);
    await expect(prompt).toBeHidden();
  });

  test('keeps the prompt out of the deterministic capture', async ({ page }) => {
    await page.goto('/render');
    await page.waitForFunction(
      () => (window as never as { __roccoRender?: { ready?: boolean } }).__roccoRender?.ready === true,
    );
    await expect(page.getByRole('button', { name: /Turn the sound on/i })).toHaveCount(0);
    // A playing media element would also make the captured frames non-deterministic.
    await expect(page.locator('audio')).toHaveCount(0);
  });
});
