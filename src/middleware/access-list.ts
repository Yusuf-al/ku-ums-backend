import { NextFunction, Request, Response } from "express";
import { AccessList } from "../../generated/prisma/client";

const accessList = (...requiredPermissions: AccessList[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const hasPermission = requiredPermissions.every((permission) =>
      user.accessList?.includes(permission),
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action",
      });
    }

    next();
  };
};

export default accessList;
