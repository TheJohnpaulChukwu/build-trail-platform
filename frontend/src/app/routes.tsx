import { Link, redirect, type RouteObject } from "react-router-dom";
import { Connection } from "./connection.js";
import styles from "./shell.module.css";
import { Courses, CourseNavigation } from "../features/catalogue/navigation.js";
import { Shell } from "./shell.js";
import { LoginPage, AuthCallbackPage } from "../features/auth/pages.js";

function NotFound() {
  return (
    <section className={styles.empty}>
      <p className={styles.eyebrow}>LET’S GET YOU BACK</p>
      <title>Page not found · BuildTrail</title>
      <h1>Page not found</h1>
      <p>This link doesn’t lead to a page in BuildTrail.</p>
      <Link className={styles.primaryLink} to="/courses">
        Back to courses
      </Link>
    </section>
  );
}
function RouteError() {
  return (
    <main className={styles.empty}>
      <title>Unable to open this page · BuildTrail</title>
      <h1>Unable to open this page</h1>
      <a href="/courses">Return to courses</a>
    </main>
  );
}
export const routes: RouteObject[] = [
  {
    element: <Shell />,
    hydrateFallbackElement: <p role="status">Opening BuildTrail…</p>,
    errorElement: <RouteError />,
    children: [
      { path: "/", loader: () => redirect("/courses") },
      { path: "/courses", element: <Courses /> },
      { path: "/login", element: <LoginPage /> },
      { path: "/privacy", lazy: () => import("../features/privacy/page.js") },
      { path: "/auth/callback", element: <AuthCallbackPage /> },
      { path: "/courses/:courseSlug", element: <CourseNavigation /> },
      {
        path: "/courses/:courseSlug/lessons/:lessonSlug",
        element: <CourseNavigation />,
      },
      {
        path: "/courses/:courseSlug/reference/:referenceSlug",
        element: <CourseNavigation />,
      },
      ...(import.meta.env.DEV
        ? [
            { path: "/connection", element: <Connection /> },
            {
              path: "/design-preview",
              lazy: () => import("../preview/design-preview.js"),
            },
          ]
        : []),
      { path: "*", element: <NotFound /> },
    ],
  },
];
