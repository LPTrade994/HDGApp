const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

config.resolver = {
  ...config.resolver,
  blockList: [
    /\.local\/.*/,
  ],
  resolveRequest: (context, moduleName, platform) => {
    if (platform === "web" && moduleName === "@stripe/stripe-react-native") {
      return {
        filePath: path.resolve(__dirname, "stubs/stripe-react-native.web.js"),
        type: "sourceFile",
      };
    }
    return context.resolveRequest(context, moduleName, platform);
  },
};

module.exports = config;
