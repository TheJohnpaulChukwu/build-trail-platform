import { route, index, type RouteConfig } from "@react-router/dev/routes";
export default [
  index("routes/home.tsx"),
  route("docs/*", "routes/docs.tsx"),
] satisfies RouteConfig;
