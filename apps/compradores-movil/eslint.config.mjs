import config from "@clover/config/eslint";

export default [...config, { ignores: ["dist/**", ".expo/**", "web-build/**", "jest.setup.js", "babel.config.js", "metro.config.js"] }];
