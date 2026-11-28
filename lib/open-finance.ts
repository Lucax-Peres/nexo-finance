export type OpenFinanceProvider = "pluggy" | "belvo" | "provider";

export type OpenFinanceStatus = {
  bankConnected: false;
  status: "not_configured";
  requirements: [
    "provider_account",
    "production_access",
    "holder_consent",
    "webhook_verification",
  ];
};

export function openFinanceStatus(): OpenFinanceStatus {
  return {
    bankConnected: false,
    status: "not_configured",
    requirements: [
      "provider_account",
      "production_access",
      "holder_consent",
      "webhook_verification",
    ],
  };
}
