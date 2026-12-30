import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import config from "../../config";
import AppError from "../../errors/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { scopeOf } from "../../utils/disciplineScope";
import { sendResponse } from "../../utils/sendResponse";
import { textQuery } from "../../utils/textQuery";
import { ITermPaymentQuery, PaymentOutcome } from "./payment.interface";
import { paymentService } from "./payment.service";

/** Off = these addresses do not exist */
const requirePaymentModule = (
  req: Request,
  res: Response,
  next: NextFunction,
) =>
  next(config.payment.enabled ? undefined : AppError.notFound("Route not found"));

const getConfig = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Payment settings",
    data: paymentService.getConfig(),
  });
});

const getMyCurrentPayment = catchAsync(async (req: Request, res: Response) => {
  const result = await paymentService.getMyCurrentPayment(req.user.sid);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Current term payment retrieved successfully",
    data: result,
  });
});

const getMySlips = catchAsync(async (req: Request, res: Response) => {
  const result = await paymentService.getMySlips(req.user.sid);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Payment slips retrieved successfully",
    data: result,
  });
});

const startPayment = catchAsync(async (req: Request, res: Response) => {
  const result = await paymentService.startPayment(
    req.user.sid,
    req.body.client,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Payment page opened",
    data: result,
  });
});

const getTermPayments = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await paymentService.getTermPayments(
    textQuery(req) as ITermPaymentQuery,
    scopeOf(req.user),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Term payments retrieved successfully",
    data,
    meta,
  });
});

/* ---------- Called by the gateway, without a login ---------- */

const textOf = (value: unknown) =>
  typeof value === "string" && value ? value : undefined;

/** The gateway sends the student's browser here. It always goes on to a page */
const handleCallback = catchAsync(async (req: Request, res: Response) => {
  const tranId = textOf(req.body?.tran_id);
  const valId = textOf(req.body?.val_id);
  let outcome: PaymentOutcome = "pending";

  try {
    if (req.params.event === "success" && valId) {
      outcome = await paymentService.settlePayment(valId, tranId);
    } else if (req.params.event === "fail") {
      outcome = await paymentService.closeAttempt(tranId, "failed");
    } else if (req.params.event === "cancel") {
      outcome = await paymentService.closeAttempt(tranId, "cancelled");
    }
  } catch (error) {
    // Not checked is not failed: the IPN or the next try finds the payment
    console.error("Payment callback:", (error as Error).message);
  }

  res.redirect(
    httpStatus.SEE_OTHER,
    req.query.client === "app"
      ? `${config.payment.api_url}/api/v1/payment/result?payment=${outcome}`
      : `${config.payment.web_url}/student/dashboard/term-registration?payment=${outcome}`,
  );
});

/** The mobile app closes the payment page when it sees this address */
const showResult = (req: Request, res: Response) => {
  res.type("text/plain").send("You can go back to the app now.");
};

/** Server to server: arrives also when the student closed the page */
const handleIpn = catchAsync(async (req: Request, res: Response) => {
  const valId = textOf(req.body?.val_id);
  const result = valId
    ? await paymentService.settlePayment(valId, textOf(req.body?.tran_id))
    : "ignored";

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: `IPN received: ${result}`,
  });
});

export const paymentController = {
  requirePaymentModule,
  getConfig,
  getMyCurrentPayment,
  getMySlips,
  startPayment,
  getTermPayments,
  handleCallback,
  showResult,
  handleIpn,
};
