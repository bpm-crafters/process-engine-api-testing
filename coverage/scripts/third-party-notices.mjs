import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

let notices = readFileSync('src/main/resources/META-INF/NOTICE', 'utf8') + '\n';
notices += readFileSync('src/main/resources/META-INF/LICENSES/process-test-coverage-LICENSE.txt', 'utf8') + '\n';
const visited = new Set();

// Follow Node's dependency lookup paths, including pnpm's symlinks and virtual store.
// This also works for packages that do not export their package.json.
function appendPackage(name, parent, required) {
  const require = createRequire(path.join(parent, 'package.json'));
  const location = require.resolve.paths(name)
    ?.map(directory => path.join(directory, name))
    .find(directory => existsSync(path.join(directory, 'package.json')));
  if (!location) {
    if (required) throw new Error(`Missing installed dependency ${name} required by ${parent}`);
    return;
  }
  const directory = realpathSync(location);
  if (visited.has(directory)) return;
  visited.add(directory);
  const metadata = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8'));
  notices += `\n----- ${metadata.name} ${metadata.version} (${metadata.license ?? 'see license text'}) -----\n`;
  for (const file of readdirSync(directory).filter(file => /^(license|licence|copying|notice)(\.|$)/i.test(file)).sort()) {
    notices += readFileSync(path.join(directory, file), 'utf8') + '\n';
  }
  const optional = { ...metadata.peerDependencies, ...metadata.optionalDependencies };
  for (const dependency of Object.keys({ ...optional, ...metadata.dependencies }).sort()) {
    appendPackage(dependency, directory, dependency in (metadata.dependencies ?? {}) && !(dependency in optional));
  }
}

const root = process.cwd();
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
for (const name of Object.keys(manifest.dependencies).sort()) appendPackage(name, root, true);

const target = 'target/generated-resources/META-INF/process-engine-api-testing/coverage';
mkdirSync(target, { recursive: true });
writeFileSync(path.join(target, 'THIRD-PARTY-NOTICES.txt'), notices);
