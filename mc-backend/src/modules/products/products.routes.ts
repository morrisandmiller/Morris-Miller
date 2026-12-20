import { Router } from "express";
import { getPublishedProductByIdOrSlug, listPublishedProducts } from "./products.service";

export const productsRouter = Router();

productsRouter.get("/", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const featured =
    req.query.featured === "true" ? true : req.query.featured === "false" ? false : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;

  const products = await listPublishedProducts({ category, featured, q });
  res.json(products);
});

productsRouter.get("/:id", async (req, res) => {
  const product = await getPublishedProductByIdOrSlug(String(req.params.id));
  res.json(product);
});
