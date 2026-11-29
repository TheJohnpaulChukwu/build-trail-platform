import { Link, Outlet, redirect, type RouteObject } from "react-router-dom";
import { Connection } from "./connection.js";
import styles from "./shell.module.css";

function Shell() {
  return (
    <div className={styles.shell}>
      <a href="#main">Skip to content</a>
      <header>
        <Link to="/courses">BuildTrail</Link>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
function Courses() {
  return (
    <>
      <h1>Courses</h1>
      <p>The course library is being prepared.</p>
    </>
  );
}
function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <Link to="/courses">Back to courses</Link>
    </>
  );
}
function RouteError() {
  return (
    <main>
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
        ? [{ path: "/connection", element: <Connection /> }]
        : []),
      { path: "*", element: <NotFound /> },
    ],
  },
];
