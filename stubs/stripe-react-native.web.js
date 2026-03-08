const React = require("react");

function StripeProvider({ children }) {
  return children;
}

function useStripe() {
  return {
    initPaymentSheet: async () => ({ error: { message: "Stripe non disponibile su web" } }),
    presentPaymentSheet: async () => ({ error: { message: "Stripe non disponibile su web" } }),
    confirmPayment: async () => ({ error: { message: "Stripe non disponibile su web" } }),
    createToken: async () => ({ error: { message: "Stripe non disponibile su web" } }),
    handleNextAction: async () => ({ error: { message: "Stripe non disponibile su web" } }),
  };
}

module.exports = {
  StripeProvider,
  useStripe,
  default: { StripeProvider, useStripe },
};
