const provenancePredicateType = 'https://slsa.dev/provenance/v1';

// npm's read replicas lag a publish: for a short window after a staged package
// goes public, the version and its attestations can still read as 404. The
// finalize step runs immediately after approval, so it polls through that
// window instead of failing the release.
export const REGISTRY_PROPAGATION_TIMEOUT_MS = 5 * 60_000;
export const REGISTRY_PROPAGATION_INTERVAL_MS = 10_000;

function fail(message) {
  throw new Error(message);
}

// A 404 from the registry right after publish means "not propagated yet". Any
// other failure (auth, provenance mismatch, signature mismatch) is real and must
// not be retried.
export function isRegistryPropagationError(error) {
  return /\b(?:E404|404)\b/.test(String(error?.message ?? ''));
}

export async function retryWhilePropagating(label, attempt, options = {}) {
  const timeoutMs = options.timeoutMs ?? REGISTRY_PROPAGATION_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? REGISTRY_PROPAGATION_INTERVAL_MS;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const log = options.log ?? ((message) => console.log(message));
  const deadline = now() + timeoutMs;

  for (let attemptNumber = 1; ; attemptNumber += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (!isRegistryPropagationError(error) || now() >= deadline) {
        throw error;
      }
      log(`${label} is not visible in the npm registry yet (attempt ${attemptNumber}); retrying in ${Math.round(intervalMs / 1000)}s.`);
      await sleep(intervalMs);
    }
  }
}

export function getChangelogSection(markdown, version) {
  const heading = `## [${version}]`;
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line === heading || line.startsWith(`${heading} - `));

  if (start === -1) {
    fail(`CHANGELOG.md is missing a ${heading} section.`);
  }

  const endOffset = lines.slice(start + 1).findIndex((line) => /^## \[[^\]]+\]/.test(line));
  const end = endOffset === -1 ? lines.length : start + 1 + endOffset;
  const body = lines.slice(start + 1, end).join('\n').trim();

  if (!body) {
    fail(`CHANGELOG.md section ${heading} is empty.`);
  }

  return body;
}

// Sections that come after "Changed" in Keep a Changelog order.
const SECTIONS_AFTER_CHANGED = ['### Deprecated', '### Removed', '### Fixed', '### Security'];

/**
 * Turns the Unreleased section into the section for `version` and adds
 * `bullets` to its "Changed" list. Whatever was already waiting under
 * Unreleased ships in this release, so it stays under the new heading and
 * Unreleased is left empty. The bullets go under the existing "### Changed"
 * heading when there is one, so the section never ends up with two.
 */
export function addReleaseToChangelog({ changelog, version, date, bullets }) {
  const marker = '## [Unreleased]';
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line === marker);
  if (start === -1) {
    fail(`CHANGELOG.md has no ${marker} section.`);
  }

  const endOffset = lines.slice(start + 1).findIndex((line) => /^## \[[^\]]+\]/.test(line));
  const end = endOffset === -1 ? lines.length : start + 1 + endOffset;
  const pending = lines.slice(start + 1, end).join('\n').trim();
  const pendingLines = pending ? pending.split('\n') : [];
  const newLines = bullets.trim().split('\n');

  let body;
  const changedAt = pendingLines.findIndex((line) => line.trim() === '### Changed');
  if (changedAt !== -1) {
    // Skip the blank line under the heading so the new bullets sit first.
    let firstEntry = changedAt + 1;
    while (firstEntry < pendingLines.length && pendingLines[firstEntry].trim() === '') {
      firstEntry += 1;
    }
    body = [...pendingLines.slice(0, changedAt + 1), '', ...newLines, ...pendingLines.slice(firstEntry)];
  } else {
    const laterAt = pendingLines.findIndex((line) => SECTIONS_AFTER_CHANGED.includes(line.trim()));
    const before = laterAt === -1 ? pendingLines : pendingLines.slice(0, laterAt);
    // Drop the blank line that separated `before` from the later section.
    while (before.length && before[before.length - 1].trim() === '') {
      before.pop();
    }
    const after = laterAt === -1 ? [] : pendingLines.slice(laterAt);
    body = [
      ...before,
      ...(before.length ? [''] : []),
      '### Changed',
      '',
      ...newLines,
      ...(after.length ? ['', ...after] : []),
    ];
  }

  const rest = lines.slice(end);
  return [
    ...lines.slice(0, start + 1),
    '',
    `## [${version}] - ${date}`,
    '',
    ...body,
    ...(rest.length ? ['', ...rest] : ['']),
  ].join('\n');
}

export function parseProvenanceStatement(attestationResponse) {
  const attestation = attestationResponse?.attestations?.find(
    (candidate) => candidate?.predicateType === provenancePredicateType,
  );
  const encodedPayload = attestation?.bundle?.dsseEnvelope?.payload;

  if (typeof encodedPayload !== 'string' || !encodedPayload) {
    fail(`npm attestation response has no ${provenancePredicateType} payload.`);
  }

  let statement;
  try {
    statement = JSON.parse(Buffer.from(encodedPayload, 'base64').toString('utf8'));
  } catch (error) {
    fail(`npm provenance payload is not valid JSON: ${error.message}`);
  }

  if (statement?.predicateType !== provenancePredicateType) {
    fail(`npm provenance payload has unexpected predicate type ${String(statement?.predicateType)}.`);
  }

  return statement;
}

export function assertReleaseProvenance(statement, expected) {
  const workflow = statement?.predicate?.buildDefinition?.externalParameters?.workflow;
  const dependencies = statement?.predicate?.buildDefinition?.resolvedDependencies;
  const commit = Array.isArray(dependencies)
    ? dependencies.find((dependency) => typeof dependency?.digest?.gitCommit === 'string')?.digest.gitCommit
    : undefined;
  const subjectNames = Array.isArray(statement?.subject)
    ? statement.subject.map((subject) => {
        try {
          return decodeURIComponent(subject?.name);
        } catch {
          return subject?.name;
        }
      })
    : [];
  const expectedSubject = `pkg:npm/${expected.packageName}@${expected.version}`;

  const checks = [
    [subjectNames.includes(expectedSubject), `package subject ${expectedSubject}`],
    [workflow?.repository === expected.repository, `repository ${expected.repository}`],
    [workflow?.path === expected.workflowPath, `workflow path ${expected.workflowPath}`],
    [workflow?.ref === expected.ref, `workflow ref ${expected.ref}`],
    [commit === expected.commit, `commit ${expected.commit}`],
  ];

  const failed = checks.find(([matches]) => !matches);
  if (failed) {
    fail(`npm provenance does not match expected ${failed[1]}.`);
  }
}

export function parseRemoteTagTarget(output, tagName) {
  const lines = output.trim().split(/\r?\n/).filter(Boolean);
  const peeledSuffix = `refs/tags/${tagName}^{}`;
  const directSuffix = `refs/tags/${tagName}`;
  const peeled = lines.find((line) => line.endsWith(peeledSuffix));
  const direct = lines.find((line) => line.endsWith(directSuffix));
  const match = peeled ?? direct;

  return match?.split(/\s+/)[0] ?? null;
}

function parseReleaseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) {
    fail(`Not a SemVer version: ${JSON.stringify(version)}.`);
  }
  // BigInt, not Number: SemVer puts no upper bound on a numeric identifier, and
  // two values above Number.MAX_SAFE_INTEGER would otherwise compare equal.
  return {
    core: [BigInt(match[1]), BigInt(match[2]), BigInt(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareBigInt(a, b) {
  return a === b ? 0 : a < b ? -1 : 1;
}

// SemVer precedence: negative when a < b, zero when equal, positive when a > b.
export function compareReleaseVersions(a, b) {
  const left = parseReleaseVersion(a);
  const right = parseReleaseVersion(b);
  for (let index = 0; index < 3; index += 1) {
    const order = compareBigInt(left.core[index], right.core[index]);
    if (order !== 0) {
      return order;
    }
  }
  // A version without a prerelease outranks the same core with one.
  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    return right.prerelease.length - left.prerelease.length;
  }
  for (let index = 0; index < Math.max(left.prerelease.length, right.prerelease.length); index += 1) {
    const l = left.prerelease[index];
    const r = right.prerelease[index];
    if (l === undefined || r === undefined) {
      return l === undefined ? -1 : 1;
    }
    const lNumeric = /^\d+$/.test(l);
    const rNumeric = /^\d+$/.test(r);
    if (lNumeric && rNumeric) {
      const order = compareBigInt(BigInt(l), BigInt(r));
      if (order !== 0) {
        return order;
      }
      continue;
    }
    if (lNumeric !== rNumeric) {
      return lNumeric ? -1 : 1;
    }
    if (!lNumeric && l !== r) {
      return l < r ? -1 : 1;
    }
  }
  return 0;
}

// A release that isn't already public must be higher than the version npm
// currently serves as `latest`. A free version number is not enough: 0.7.1 was
// unused when 0.8.0 was already out, and `npm publish` refuses to move `latest`
// backwards, so that release prep could only fail after it had merged.
export function assertVersionAdvancesLatest({ version, latestVersion, npmPublished }) {
  if (npmPublished || !latestVersion) {
    return;
  }
  if (compareReleaseVersions(version, latestVersion) <= 0) {
    fail(
      `Release version ${version} is not higher than ${latestVersion}, the version npm currently serves as latest. ` +
        'Check package.json on main: the release must be numbered after the last published version.',
    );
  }
}

export function assertReleaseStateAllowed({ dryRun, npmPublished, tagExists, version }) {
  if (!dryRun) {
    return;
  }
  if (npmPublished) {
    fail(`npm package @navels/neal@${version} already exists.`);
  }
  if (tagExists) {
    fail(`Remote tag v${version} already exists on origin.`);
  }
}
