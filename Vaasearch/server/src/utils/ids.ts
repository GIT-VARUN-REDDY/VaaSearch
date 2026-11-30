import { badRequest } from "./errors.js";

/** Rejects malformed ids with 400 instead of letting Mongoose throw a CastError (500). */
export function parseId(id: unknown): string {
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) throw badRequest("Invalid id");
  return id;
}
