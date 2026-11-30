import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, Suspense, lazy, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/layout/Layout";
import { useAuth } from "./stores/auth";
import "./styles/index.css";

const HomePage = lazy(() => import("./pages/HomePage"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
const PropertyPage = lazy(() => import("./pages/PropertyPage"));
const BookingsPage = lazy(() => import("./pages/BookingsPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const ListPage = lazy(() => import("./pages/ListPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    return this.state.failed ? (
      <main className="container auth-wrap"><div className="glass state-box"><h3>Something went wrong</h3><p>Reload the page to try again.</p><button onClick={() => location.reload()} className="btn btn-primary btn-sm">Reload</button></div></main>
    ) : this.props.children;
  }
}

function NotFound() {
  return <main className="container auth-wrap"><div className="glass state-box"><h3>Page not found</h3><p>That page does not exist.</p><a href="/" className="btn btn-primary btn-sm">Go home</a></div></main>;
}

function App() {
  const bootstrap = useAuth((s) => s.bootstrap);
  useEffect(() => { void bootstrap(); }, [bootstrap]);
  return (
    <Suspense fallback={<div aria-busy="true" className="container" style={{ padding: "4rem 0" }}><div className="skeleton short" /></div>}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/properties/:id" element={<PropertyPage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/list" element={<ListPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter><App /></BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
