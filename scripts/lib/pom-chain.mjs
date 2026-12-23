// Lesson 47 moves build conventions from apps/ledger-api/pom.xml into a published platform parent
// (dev.ledger-platform:ledger-parent, source in platform/ledger-parent/pom.xml). Structural checks of earlier lessons
// that look for such a convention "in the parent POM" use this helper so they keep grading the same fact after the move.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

/** Comment-free text of the platform parent that apps/ledger-api inherits, or '' when it inherits Boot's parent directly. */
export function platformParentPom(apiDir) {
  const apiPom = path.join(apiDir, 'pom.xml');
  if (!existsSync(apiPom)) return '';
  const parentBlock = (strip(readFileSync(apiPom, 'utf8')).match(/<parent>([\s\S]*?)<\/parent>/) ?? [])[1] ?? '';
  if (!/<artifactId>\s*ledger-parent\s*<\/artifactId>/.test(parentBlock)) return '';
  const file = path.resolve(apiDir, '../../platform/ledger-parent/pom.xml');
  return existsSync(file) ? strip(readFileSync(file, 'utf8')) : '';
}

/** True when the platform parent itself inherits org.springframework.boot:spring-boot-starter-parent:<version>. */
export function platformParentInheritsBoot(apiDir, version = '4.1.2') {
  const block = (platformParentPom(apiDir).match(/<parent>([\s\S]*?)<\/parent>/) ?? [])[1] ?? '';
  return /<artifactId>\s*spring-boot-starter-parent\s*<\/artifactId>/.test(block) && new RegExp(`<version>\\s*${version.replace(/\./g, '\\.')}\\s*</version>`).test(block);
}
