import type { Metadata } from 'next';
import Link from 'next/link';
import { CartProvider } from '@/components/CartProvider';
import { PreviewBanner } from '@/components/PreviewBanner';
import './styles.css';
const canonical = process.env.NEXT_PUBLIC_CANONICAL_URL ?? 'https://fatukitchens.com';
export const metadata: Metadata = {
  metadataBase: new URL(canonical),
  alternates: { canonical },
  title: "Fatu's Kitchen | Authentic Liberian Food",
  description:
    'Frozen Liberian meals and trays, prepared with care and shipped nationwide within the contiguous U.S.',
  robots: process.env.NEXT_PUBLIC_APP_ENVIRONMENT === 'preview' ? { index: false, follow: false } : undefined,
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <CartProvider>
          <PreviewBanner />
          <header>
            <Link href="/" className="brand">
              Fatu’s Kitchen
            </Link>
            <nav>
              <Link href="/">Menu</Link>
              <Link href="/orders">My order</Link>
              <Link href="/checkout">Checkout</Link>
              {process.env.NEXT_PUBLIC_APP_ENVIRONMENT === 'preview' && (
                <>
                  <Link href="/kitchen">Kitchen demo</Link>
                  <Link href="/owner-review">Owner feedback</Link>
                </>
              )}
            </nav>
          </header>
          <main>{children}</main>
          <footer>Fatu’s Kitchen LLC · Katy, Texas · +1 (346) 625-7988</footer>
        </CartProvider>
      </body>
    </html>
  );
}
