import httpStatus from "http-status";
import config from "../../config";
import AppError from "../../errors/AppError";

// Everything that is specific to SSLCommerz. Another gateway replaces only this file.
// https://developer.sslcommerz.com/doc/v4/

const TIMEOUT_MS = 15_000;

const baseUrl = () =>
  config.payment.is_live
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

export const isGatewayReady = () => {
  const { store_id, store_password, api_url, web_url } = config.payment;
  return !!(store_id && store_password && api_url && web_url);
};

const credentials = () => ({
  store_id: config.payment.store_id as string,
  store_passwd: config.payment.store_password as string,
});

const callGateway = async <T>(path: string, init?: RequestInit): Promise<T> => {
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } catch (error) {
    // Never log the address: it can contain the store password
    console.error("Payment gateway:", (error as Error).message);
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      "The payment service does not answer. Please try again in a moment",
    );
  }
};

interface IGatewaySession {
  tranId: string;
  amount: number;
  callbackUrl: (event: "success" | "fail" | "cancel" | "ipn") => string;
  customer: { name: string; email: string; phone: string; address: string };
}

/** Opens a payment page and returns its address */
export const createGatewaySession = async ({
  tranId,
  amount,
  callbackUrl,
  customer,
}: IGatewaySession): Promise<string> => {
  const session = await callGateway<{
    status?: string;
    failedreason?: string;
    GatewayPageURL?: string;
  }>("/gwprocess/v4/api.php", {
    method: "POST",
    body: new URLSearchParams({
      ...credentials(),
      total_amount: amount.toFixed(2),
      currency: "BDT",
      tran_id: tranId,
      success_url: callbackUrl("success"),
      fail_url: callbackUrl("fail"),
      cancel_url: callbackUrl("cancel"),
      ipn_url: callbackUrl("ipn"),
      cus_name: customer.name,
      cus_email: customer.email,
      cus_phone: customer.phone,
      cus_add1: customer.address,
      cus_city: "Khulna",
      cus_postcode: "9208",
      cus_country: "Bangladesh",
      shipping_method: "NO",
      product_name: "Term registration fee",
      product_category: "Education",
      product_profile: "non-physical-goods",
    }),
  });

  if (session.status !== "SUCCESS" || !session.GatewayPageURL) {
    console.error("Payment gateway refused:", session.failedreason);
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      "The payment page could not be opened. Please try again later",
    );
  }
  return session.GatewayPageURL;
};

export interface IGatewayPayment {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  bank_tran_id?: string;
  card_type?: string;
  risk_level?: string | number;
}

export const isPaidStatus = (status?: string) =>
  status === "VALID" || status === "VALIDATED";

/** The only proof of a payment: what the browser or the IPN sends can be faked */
export const validatePayment = (valId: string) =>
  callGateway<IGatewayPayment>(
    `/validator/api/validationserverAPI.php?${new URLSearchParams({
      ...credentials(),
      val_id: valId,
      format: "json",
    })}`,
  );

/** The paid try of a transaction, for when no message about it arrived */
export const findPaymentOf = async (tranId: string) => {
  const { element } = await callGateway<{ element?: IGatewayPayment[] }>(
    `/validator/api/merchantTransIDvalidationAPI.php?${new URLSearchParams({
      ...credentials(),
      tran_id: tranId,
      format: "json",
    })}`,
  );
  return Array.isArray(element)
    ? element.find((payment) => isPaidStatus(payment.status))
    : undefined;
};
