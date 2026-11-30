import type { RequestHandler } from "express";
import type { ZodTypeAny, z } from "zod";

/** Validates body/query and replaces them with parsed (stripped, typed) values. */
export const validate =
  (schemas: { body?: ZodTypeAny; query?: ZodTypeAny }): RequestHandler =>
  (req, _res, next) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body) as z.infer<typeof schemas.body>;
      if (schemas.query) {
        Object.defineProperty(req, "validatedQuery", {
          value: schemas.query.parse(req.query),
          configurable: true,
        });
      }
      next();
    } catch (e) {
      next(e);
    }
  };

export const getQuery = <T>(req: unknown): T => (req as { validatedQuery: T }).validatedQuery;
