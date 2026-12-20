import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from '@/components/AppLayout'
import { Spinner } from '@/components/ui'
import { useAuth } from '@/store/auth'

const Login = lazy(() => import('@/pages/Login'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Pos = lazy(() => import('@/pages/Pos'))
const Sales = lazy(() => import('@/pages/Sales'))
const SaleDetail = lazy(() => import('@/pages/SaleDetail'))
const ShiftClose = lazy(() => import('@/pages/ShiftClose'))
const Products = lazy(() => import('@/pages/Products'))
const Customers = lazy(() => import('@/pages/Customers'))
const FiscalCenter = lazy(() => import('@/pages/FiscalCenter'))
const Verify = lazy(() => import('@/pages/Verify'))

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function FullPageLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper text-brand">
      <div className="flex flex-col items-center gap-3">
        <Spinner className="size-6" />
        <p className="text-xs font-medium text-muted">Cargando Caja Clara…</p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<FullPageLoader />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/verificar/:code" element={<Verify />} />
          <Route
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="caja" element={<Pos />} />
            <Route path="comprobantes" element={<Sales />} />
            <Route path="comprobantes/:id" element={<SaleDetail />} />
            <Route path="cuadre" element={<ShiftClose />} />
            <Route path="productos" element={<Products />} />
            <Route path="clientes" element={<Customers />} />
            <Route path="fiscal" element={<FiscalCenter />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
