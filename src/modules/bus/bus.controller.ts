import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { IBusQuery } from "./bus.interface";
import { busServices } from "./bus.service";

const idOf = (req: Request) => String(req.params.id);

// ---------- SUPER_ADMIN ----------

const createBusIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.createBus(req.body);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Bus created successfully",
      data: result,
    });
  },
);

const getBusesFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { data, meta, pendingCount } = await busServices.getBuses(
      req.query as IBusQuery,
    );
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Buses retrieved successfully",
      // meta sits inside data, like the other lists the web portal reads
      data: { data, meta, pendingCount },
    });
  },
);

const getBusByIdFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.getBusById(idOf(req));
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Bus retrieved successfully",
      data: result,
    });
  },
);

const updateBusIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.updateBus(idOf(req), req.body);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Bus updated successfully",
      data: result,
    });
  },
);

const setBusActiveIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.setActive(idOf(req), req.body.isActive);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: req.body.isActive ? "Bus activated" : "Bus deactivated",
      data: result,
    });
  },
);

const approveDeviceIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.approveDevice(idOf(req));
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Device approved",
      data: result,
    });
  },
);

const revokeDeviceIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.revokeDevice(idOf(req));
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Device revoked",
      data: result,
    });
  },
);

const resetDeviceIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.resetDevice(idOf(req));
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Device binding reset",
      data: result,
    });
  },
);

// ---------- bus staff ----------

const loginBus = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.login(req.body);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message:
        result.status === "APPROVED"
          ? "Signed in"
          : "Waiting for the transport office to approve this phone",
      data: result,
    });
  },
);

const getMeFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.getMe(req.bus!.id);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Bus retrieved successfully",
      data: result,
    });
  },
);

const startTrackingIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.startTracking(req.bus!.id);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Location sharing started",
      data: result,
    });
  },
);

const stopTrackingIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.stopTracking(req.bus!.id);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Location sharing stopped",
      data: result,
    });
  },
);

const updateLocationIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.updateLocation(req.bus!.id, req.body);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Location received",
      data: result,
    });
  },
);

// ---------- students and teachers ----------

const getTrackableBusesFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.getTrackableBuses();
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Buses retrieved successfully",
      data: result,
    });
  },
);

const getTrackableBusFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await busServices.getTrackableBus(idOf(req));
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Bus retrieved successfully",
      data: result,
    });
  },
);

export const busController = {
  createBusIntoDB,
  getBusesFromDB,
  getBusByIdFromDB,
  updateBusIntoDB,
  setBusActiveIntoDB,
  approveDeviceIntoDB,
  revokeDeviceIntoDB,
  resetDeviceIntoDB,
  loginBus,
  getMeFromDB,
  startTrackingIntoDB,
  stopTrackingIntoDB,
  updateLocationIntoDB,
  getTrackableBusesFromDB,
  getTrackableBusFromDB,
};
