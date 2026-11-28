// import { Socket } from "socket.io";
// import jwt from "jsonwebtoken";

// import config from "../config";
// import { jwtUtils } from "../utils/jwt";
// import { parseCookie } from "cookie";

// export const socketAuth = async (
//   socket: Socket,
//   next: (err?: Error) => void,
// ) => {
//   try {
//     const cookies = parseCookie(socket.handshake.headers.cookie ?? "");

//     // Replace this with your actual access-token cookie name.
//     const accessToken = cookies["your_actual_cookie_name"];

//     if (!accessToken) {
//       return next(new Error("Authentication required"));
//     }

//     const result = jwtUtils.verifyToken(accessToken, config.jwt_access_secret);

//     if (!result.success || !result.token) {
//       return next(new Error("Invalid or expired token"));
//     }

//     socket.data.user = {
//       id: result.token.id,
//       role: result.token.role,
//       accessList: result.token.accessList,
//     };

//     next();
//   } catch {
//     next(new Error("Unauthorized socket connection"));
//   }
// };

import { Socket } from "socket.io";
import { parseCookie } from "cookie"; // newest cookie package; use `parse` on 1.x or older
import config from "../config";
import { jwtUtils } from "../utils/jwt";

// Must match the name used in res.cookie(...) when you log the user in.
const ACCESS_TOKEN_COOKIE = "accessToken";

export const socketAuth = async (
  socket: Socket,
  next: (err?: Error) => void,
) => {
  try {
    const cookies = parseCookie(socket.handshake.headers.cookie ?? "");
    const accessToken = cookies[ACCESS_TOKEN_COOKIE];

    if (!accessToken) {
      return next(new Error("Authentication required"));
    }

    const result = jwtUtils.verifyToken(accessToken, config.jwt_access_secret);

    if (!result.success || !result.token) {
      return next(new Error("Invalid or expired token"));
    }

    socket.data.user = {
      id: result.token.id,
      role: result.token.role,
      accessList: result.token.accessList,
    };

    next();
  } catch {
    next(new Error("Unauthorized socket connection"));
  }
};
