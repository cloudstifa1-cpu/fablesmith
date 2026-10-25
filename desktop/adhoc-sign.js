// Mac builds are not signed with a paid Apple certificate, but Apple Silicon
// Macs refuse to open apps with no signature at all, so give it a free
// "ad-hoc" signature. Users still right-click > Open the first time.
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
