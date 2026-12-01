/**
 * Xcode 27 rejects pod targets below iOS 15 (RNSVGFilters ships 12.4). Raise
 * every pod target to at least 15.0 in the generated Podfile's post_install,
 * so `expo prebuild` keeps the fix instead of it living in a hand-edited ios/.
 */
const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const MARK = "# withPodsMinDeploymentTarget";
const SNIPPET = `
    ${MARK}
    installer.pods_project.targets.each do |t|
      t.build_configurations.each do |c|
        if c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 15.0
          c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
        end
      end
    end`;

module.exports = function withPodsMinDeploymentTarget(config) {
  return withDangerousMod(config, [
    "ios",
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, "Podfile");
      let src = fs.readFileSync(file, "utf8");
      if (!src.includes(MARK)) {
        src = src.replace(/(post_install do \|installer\|\n)/, `$1${SNIPPET}\n`);
        fs.writeFileSync(file, src);
      }
      return cfg;
    },
  ]);
};
