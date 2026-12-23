import ProductCatalogueClient from './ProductCatalogueClient';

export const metadata = { title: 'Handmade Flowers & Gifts' };
export const instant = false;

export default function ProductsPage() {
  return <ProductCatalogueClient />;
}
