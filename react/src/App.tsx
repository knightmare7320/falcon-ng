import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { RouterProvider } from "react-router-dom";

import { AppRouter } from "./AppRouter";
import { uiActions } from "./store/ui.slice";
import { authActions } from "./store/auth.slice";
import { UNAUTHORIZED_EVENT } from "./util/api";

export default function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(authActions.tryLoadLocal());
    dispatch(uiActions.fetchRegions());
    dispatch(uiActions.fetchL4Markets());
    dispatch(uiActions.fetchL5Markets());
    dispatch(uiActions.fetchOrgClusters());
  }, []);

  // The API rejected our token: end the session (also clears localStorage).
  useEffect(() => {
    const onUnauthorized = () => dispatch(authActions.setLogout());
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [dispatch]);

  return (
    <RouterProvider router={AppRouter} />
  );
}