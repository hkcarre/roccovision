#!/usr/bin/env node
/**
 * Narration via Google Cloud Text-to-Speech.
 *
 * ONE-TIME SETUP (needs to be done by you, not by this script):
 *
 *   gcloud auth application-default login
 *   gcloud config set project YOUR_PROJECT_ID
 *   gcloud auth application-default set-quota-project YOUR_PROJECT_ID
 *   gcloud services enable texttospeech.googleapis.com
 *
 * The third line is not optional and is the one everybody omits. User
 * credentials cannot bill a request on their own, so the API rejects the call
 * until a quota project is named. See the long note by the header below.
 *
 * On Windows, say `gcloud.cmd` instead of `gcloud`. PowerShell resolves the
 * bare name to gcloud.ps1 and its default execution policy then refuses to
 * load it, reporting "running scripts is disabled on this system" — which
 * reads like a gcloud problem but is purely a shell one.
 *
 * Then:
 *
 *   node pipelines/narration/google-tts.mjs
 *   node pipelines/narration/mix.mjs          # rebuild the mix with the new voice
 *
 * Our whole script is roughly 400 characters, which sits inside the free
 * monthly tier for every voice class, so this costs nothing in practice.
 *
 * Voice choice: a deadpan British read suits a mission briefing about a very
 * small dog. Override with --voice=... if you want a different one;
 * `gcloud ml speech` has no list command for TTS, so use:
 *   curl -s -H "Authorization: Bearer $(gcloud auth application-default print-access-token)" \
 *     https://texttospeech.googleapis.com/v1/voices?languageCode=en-GB | jq -r '.voices[].name'
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { loadTimeline, ROOT } from '../lib/load-timeline.mjs';

const run = promisify(execFile);
const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
};

const VOICE = arg('voice', 'en-GB-Neural2-B');
const LANG = arg('lang', 'en-GB');
const RATE = Number(arg('rate', '0.96'));
const PITCH = Number(arg('pitch', '-1.0'));
const OUT = path.join(ROOT, 'assets/audio');

const { SCENES, sceneStartMs } = await loadTimeline();

await mkdir(OUT, { recursive: true });

/* ---- auth ---- */

/**
 * Windows resolves `gcloud` to gcloud.ps1 first, which PowerShell's default
 * Restricted execution policy refuses to load. We go through cmd.exe here
 * anyway, but naming the .cmd keeps the printed instructions copy-pasteable.
 */
const GCLOUD = process.platform === 'win32' ? 'gcloud.cmd' : 'gcloud';

let token;
try {
  const { stdout } = await run(GCLOUD, ['auth', 'application-default', 'print-access-token'], {
    shell: process.platform === 'win32',
  });
  token = stdout.trim();
} catch {
  console.error(
    '\nNo Google Cloud credentials available.\n\n' +
      'Run these once, then re-run this script:\n\n' +
      `  ${GCLOUD} auth application-default login\n` +
      `  ${GCLOUD} config set project YOUR_PROJECT_ID\n` +
      `  ${GCLOUD} auth application-default set-quota-project YOUR_PROJECT_ID\n` +
      `  ${GCLOUD} services enable texttospeech.googleapis.com\n\n` +
      (process.platform === 'win32'
        ? 'On Windows use gcloud.cmd, not gcloud: PowerShell\'s default execution\n' +
          'policy refuses to load the gcloud.ps1 wrapper, and the error it gives\n' +
          '("running scripts is disabled on this system") looks like a gcloud\n' +
          'failure rather than a shell one. The .cmd batch file is unaffected.\n\n'
        : '') +
      'Falling back is handled by pipelines/narration/synthesize.mjs, which uses\n' +
      'the local Windows SAPI voice and needs no account.\n',
  );
  process.exit(1);
}

if (!token) {
  console.error('gcloud returned an empty access token.');
  process.exit(1);
}

/*
 * The quota project, and why this is not optional.
 *
 * Application Default Credentials obtained through `gcloud auth
 * application-default login` are *user* credentials. A user account is not
 * itself a billable entity, so Google cannot tell which project to charge and
 * meter a request against. It therefore refuses the call outright with:
 *
 *   "The texttospeech.googleapis.com API requires a quota project,
 *    which is not set by default."
 *
 * Google's client libraries read `quota_project_id` out of the ADC JSON and
 * attach it for you. We speak raw HTTP through curl, so nothing attaches it
 * and `gcloud auth application-default set-quota-project` appears to have had
 * no effect at all - the value is written to disk correctly and simply never
 * read. The header below is what the libraries would have sent.
 *
 * Service-account credentials do not need this, which is exactly why the
 * omission is easy to miss: the same code works unchanged in CI.
 */
let quotaProject = arg('project', '');

if (!quotaProject) {
  // Written by `gcloud auth application-default set-quota-project`.
  const adc =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    (process.platform === 'win32'
      ? path.join(process.env.APPDATA ?? '', 'gcloud', 'application_default_credentials.json')
      : path.join(process.env.HOME ?? '', '.config/gcloud/application_default_credentials.json'));
  try {
    quotaProject = JSON.parse(await readFile(adc, 'utf8')).quota_project_id ?? '';
  } catch {
    /* fall through to the active gcloud config */
  }
}

if (!quotaProject) {
  try {
    const { stdout } = await run(GCLOUD, ['config', 'get-value', 'project'], {
      shell: process.platform === 'win32',
    });
    const v = stdout.trim();
    if (v && v !== '(unset)') quotaProject = v;
  } catch {
    /* handled below */
  }
}

if (!quotaProject) {
  console.error(
    '\nNo quota project set, and user credentials cannot bill a request without one.\n\n' +
      `  ${GCLOUD} auth application-default set-quota-project YOUR_PROJECT_ID\n\n` +
      'Or pass it directly:  node pipelines/narration/google-tts.mjs --project=YOUR_PROJECT_ID\n',
  );
  process.exit(1);
}

console.log(`Billing requests to quota project: ${quotaProject}`);

/* ---- synthesise ---- */

/**
 * Light SSML so the read lands as a briefing rather than a sentence-reader:
 * a beat after the opening clause, and emphasis on the joke's pivot word.
 * Everything else is left alone - over-marked SSML sounds worse, not better.
 */
function toSSML(text) {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<speak>${escaped.replace(/\. /g, '.<break time="320ms"/> ')}</speak>`;
}

const results = [];

for (const scene of SCENES) {
  if (!scene.narration) continue;

  const body = JSON.stringify({
    input: { ssml: toSSML(scene.narration) },
    voice: { languageCode: LANG, name: VOICE },
    audioConfig: {
      audioEncoding: 'LINEAR16',
      sampleRateHertz: 48000,
      speakingRate: RATE,
      pitch: PITCH,
      effectsProfileId: ['headphone-class-device'],
    },
  });

  const payload = path.join(OUT, `_req-${scene.id}.json`);
  await writeFile(payload, body, 'utf8');

  const { stdout } = await run(
    'curl',
    [
      '-sS',
      '-X', 'POST',
      '-H', `Authorization: Bearer ${token}`,
      '-H', `x-goog-user-project: ${quotaProject}`,
      '-H', 'Content-Type: application/json; charset=utf-8',
      '--data-binary', `@${payload}`,
      'https://texttospeech.googleapis.com/v1/text:synthesize',
    ],
    { maxBuffer: 1024 * 1024 * 32 },
  );
  await rm(payload, { force: true });

  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    console.error(`Unparseable response for ${scene.id}: ${stdout.slice(0, 300)}`);
    process.exit(1);
  }

  if (parsed.error) {
    console.error(`\nGoogle TTS error for ${scene.id}: ${parsed.error.message}`);
    if (/has not been used|disabled/i.test(parsed.error.message)) {
      console.error('Enable it with: gcloud services enable texttospeech.googleapis.com');
    }
    process.exit(1);
  }

  const file = path.join(OUT, `vo-${scene.id}.wav`);
  await writeFile(file, Buffer.from(parsed.audioContent, 'base64'));

  const { stdout: dur } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', file,
  ]);
  const seconds = parseFloat(dur.trim());
  const startMs = sceneStartMs(scene.id, SCENES);
  const delayMs = startMs + 420;
  const overflow = (delayMs + seconds * 1000 - (startMs + scene.durationMs)) / 1000;

  results.push({ id: scene.id, seconds, delayMs });
  console.log(
    `  vo-${scene.id.padEnd(14)} ${seconds.toFixed(2)}s @ ${(delayMs / 1000).toFixed(2)}s` +
      (overflow > 0 ? `  WARNING overruns its scene by ${overflow.toFixed(2)}s` : ''),
  );
}

await writeFile(
  path.join(OUT, 'voice-provenance.json'),
  JSON.stringify(
    {
      provider: 'Google Cloud Text-to-Speech',
      voice: VOICE,
      languageCode: LANG,
      speakingRate: RATE,
      pitch: PITCH,
      generatedAt: new Date().toISOString(),
      lines: results,
      note:
        'Audio generated from the shared timeline narration. Google Cloud TTS output ' +
        'may be used in production under the Google Cloud Platform terms; re-check ' +
        'those terms before commercial distribution.',
    },
    null,
    2,
  ),
);

console.log(`\nVoice: ${VOICE}. Now rebuild the mix:\n  node pipelines/narration/mix.mjs\n`);
