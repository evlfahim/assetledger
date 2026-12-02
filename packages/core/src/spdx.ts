// Embedded subset of SPDX license identifiers (advisory check, not exhaustive).
export const SPDX_LICENSES: readonly string[] = [
  "Apache-2.0","BSD-2-Clause","BSD-3-Clause","CC0-1.0","CC-BY-4.0","CC-BY-SA-4.0",
  "GPL-2.0-only","GPL-2.0-or-later","GPL-3.0-only","GPL-3.0-or-later","LGPL-2.1-only",
  "LGPL-2.1-or-later","LGPL-3.0-only","LGPL-3.0-or-later","MPL-2.0","MIT","MIT-0",
  "Unlicense","ISC","BSD-1-Clause","Zlib","0BSD","WTFPL","EPL-2.0","AGPL-3.0-only",
  "AGPL-3.0-or-later","GFDL-1.3-only","GFDL-1.3-or-later","Artistic-2.0","BSL-1.0",
  "CDDL-1.0","CPAL-1.0","EUPL-1.2","HPND-1.0","IPL-1.0","OFL-1.1","OFL-1.1-no-derivatives",
  "PD","Python-2.0","Ruby","PostgreSQL","SSPL-1.0","Unlicense","CC-BY-SA-3.0","CC-BY-3.0",
  "CC-BY-2.0","CC-BY-NC-4.0","CC-BY-NC-SA-4.0","CC-BY-ND-4.0","CC-BY-ND-NC-4.0",
];

const SET = new Set(SPDX_LICENSES);
export function isSpdxLicense(id: string): boolean {
  return SET.has(id);
}
