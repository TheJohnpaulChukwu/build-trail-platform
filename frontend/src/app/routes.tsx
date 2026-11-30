import { Link, redirect, type RouteObject } from "react-router-dom";
import { Connection } from "./connection.js";
import styles from "./shell.module.css";
import { Shell } from "./shell.js";

function Courses() {
  return (
    <section className={styles.empty}>
      <p className={styles.eyebrow}>YOUR LEARNING SPACE</p>
      <h1>Courses</h1>
      <p>The course library is being prepared.</p>
      {import.meta.env.DEV && (
        <Link className={styles.primaryLink} to="/design-preview">
          Explore the study layout
        </Link>
      )}
    </section>
  );
}
function NotFound() {
  return (
    <section className={styles.empty}>
      <p className={styles.eyebrow}>LET’S GET YOU BACK</p>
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
      <h1>Unable to open this page</h1>
      <a href="/courses">Return to courses</a>
    </main>
  );
}
export const routes: RouteObject[] = [
  {
    element: <Shell />,
    errorElement: <RouteError />,
    children: [
      { path: "/", loader: () => redirect("/courses") },
      { path: "/courses", element: <Courses /> },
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
