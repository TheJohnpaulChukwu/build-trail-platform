import { route, index, type RouteConfig } from "@react-router/dev/routes";
export default [
  index("routes/home.tsx"),
  route("docs/*", "routes/docs.tsx"),
  route("search.json", "routes/search.ts"),
] satisfies RouteConfig;
