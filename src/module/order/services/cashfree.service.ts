import ENV from "../../../config/env.js";

const CASHFREE_API_VERSION = "2026-01-01";
const CASHFREE_REQUEST_TIMEOUT_MS = 15_000;

const CASHFREE_BASE_URLS = {
  SANDBOX: "https://sandbox.cashfree.com/pg",
  PRODUCTION: "https://api.cashfree.com/pg",
} as const;

type CashfreeEnvironment = keyof typeof CASHFREE_BASE_URLS;

const getCashfreeConfig = () => {
  const normalizedEnv = (ENV.CASHFREE_ENV || "SANDBOX").trim().toUpperCase();
  const environment: CashfreeEnvironment =
    normalizedEnv === "PRODUCTION" ? "PRODUCTION" : "SANDBOX";

  const clientId = ENV.CASHFREE_CLIENT_ID?.trim();
  const clientSecret = ENV.CASHFREE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    throw new Error(
      "Cashfree credentials are not configured (CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET)"
    );
  }

  return {
    environment,
    baseUrl: CASHFREE_BASE_URLS[environment],
    clientId,
    clientSecret,
  };
};

export interface CreateCashfreeOrderParams {
  orderId: string;
  amount: number;
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
}

export interface CashfreeOrderEntity {
  cf_order_id: string;
  order_id: string;
  entity?: string;
  order_currency: string;
  order_amount: number;
  order_status: string;
  payment_session_id?: string;
  order_expiry_time?: string;
  order_note?: string | null;
  created_at?: string;
  [key: string]: unknown;
}

interface CashfreeApiError {
  message?: string;
  code?: string;
  type?: string;
}

const cashfreeRequest = async <T>(
  path: string,
  init: RequestInit = {}
): Promise<T> => {
  const { baseUrl, clientId, clientSecret } = getCashfreeConfig();
  const url = `${baseUrl}${path}`;

  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-client-id": clientId,
      "x-client-secret": clientSecret,
      "x-api-version": CASHFREE_API_VERSION,
      ...(init.headers || {}),
    },
    signal: init.signal ?? AbortSignal.timeout(CASHFREE_REQUEST_TIMEOUT_MS),
  });

  const rawBody = await response.text();
  let parsedBody: unknown = null;

  if (rawBody) {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      parsedBody = { message: rawBody };
    }
  }

  if (!response.ok) {
    const cfError = (parsedBody ?? {}) as CashfreeApiError;
    console.error("Cashfree PG API Error Details:", cfError);
    throw new Error(
      cfError.message ||
        cfError.code ||
        `Cashfree API request failed with status ${response.status}`
    );
  }

  return parsedBody as T;
};

/**
 * Creates a Cashfree payment gateway order session
 */
export const createCashfreeOrder = async ({
  orderId,
  amount,
  customer,
}: CreateCashfreeOrderParams): Promise<CashfreeOrderEntity> => {
  const { environment } = getCashfreeConfig();

  let returnUrl = `${ENV.FRONTEND_URL}/order/${orderId}`;
  if (environment === "PRODUCTION" && returnUrl.startsWith("http://")) {
    returnUrl = returnUrl.replace("http://", "https://");
  }

  const requestBody = {
    order_amount: Number(amount.toFixed(2)),
    order_currency: "INR",
    order_id: orderId,
    customer_details: {
      customer_id: customer.id,
      customer_name: customer.name || "Customer",
      customer_email: customer.email || "customer@example.com",
      customer_phone: customer.phone,
    },
    order_meta: {
      return_url: returnUrl,
    },
  };

  return cashfreeRequest<CashfreeOrderEntity>("/orders", {
    method: "POST",
    body: JSON.stringify(requestBody),
  });
};

/**
 * Fetches order details from Cashfree to check status
 */
export const getCashfreeOrder = async (
  orderId: string
): Promise<CashfreeOrderEntity> => {
  if (!orderId || !orderId.trim()) {
    throw new Error("Order ID is required to fetch Cashfree order");
  }

  return cashfreeRequest<CashfreeOrderEntity>(
    `/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
    }
  );
};
