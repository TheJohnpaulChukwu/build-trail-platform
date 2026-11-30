import { AuthProvider } from "../features/auth/context.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { routes } from "./routes.js";

import "./theme.css";
import { applyTheme, readTheme } from "./appearance.js";

applyTheme(readTheme());
const root = document.getElementById("root");
if (!root) throw new Error("Missing app root");
const queryClient = new QueryClient();
const router = createBrowserRouter(routes);
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
