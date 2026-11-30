
const residences = {
  "sentral-suites": {
    id: "RES-001",
    name: "SENTRAL SUITES",
    spreadsheetId: "1AB8J7nmH9P8WoT906aBdQk_QV3zwkxUNi5ZPcqOkCRM",
    active: true,
  },

  "riveria-sentral": {
    id: "RES-002",
    name: "RIVERIA SENTRAL",
    spreadsheetId: "1l2G8tR293H3HwzgyXkTkrtXzsXX9DkJJrpD9h9WALi8",
    active: true,
  },

  "bangsar-hillpark": {
    id: "RES-003",
    name: "BANGSAR HILLPARK",
    spreadsheetId: "1MCv02nOJaQUqgsL_3KgDnVZkHN_w8I7AxkEYaaeXd5U",
    active: true,
  },

  "jendela": {
    id: "RES-004",
    name: "JENDELA",
    spreadsheetId: "14i0VCfza_KI0rlIHENBkP5MNUlEKva2d0wMw8i7cU3Y",
    active: true,
  },

  "brickfields": {
    id: "RES-005",
    name: "BRICKFIELDS",
    spreadsheetId: "1A-2s3ibS5Kd3jox0X-R3XJ8GtpRx-6uiizITWTbOgYk",
    active: true,
  },

  "skyline": {
    id: "RES-006",
    name: "SKYLINE",
    spreadsheetId: "1f_4CVuGQPITStu9SxjqSYRSlH3EWqI9vWkz7Xg4Q7AE",
    active: true,
  },

  "alix": {
    id: "RES-007",
    name: "ALIX",
    spreadsheetId: "1bI7fyrpdY8rvpgsuzZEqi4m6JTH2pKKmp4voukNds6M",
    active: true,
  },
};

function getResidence(residenceKey) {
  return residences[residenceKey] || null;
}

function getAllResidences() {
  return Object.entries(residences)
    .filter(([, residence]) => residence.active)
    .map(([key, residence]) => ({
      key,
      id: residence.id,
      name: residence.name,
    }));
}

module.exports = {
  getResidence,
  getAllResidences,
};
