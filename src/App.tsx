import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Returns from "./pages/Returns";
import Products from "./pages/Products";
import ImportPage from "./pages/ImportPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="retours" element={<Returns />} />
        <Route path="produits" element={<Products />} />
        <Route path="import" element={<ImportPage />} />
      </Route>
    </Routes>
  );
}
