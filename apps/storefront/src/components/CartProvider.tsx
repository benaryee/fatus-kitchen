'use client';
import type { CartLineInput } from '@fatu/domain';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
export interface CartLine extends CartLineInput {
  id: string;
  name: string;
  imageUrl: string;
}
interface CartContextValue {
  lines: CartLine[];
  addLine: (line: Omit<CartLine, 'id'>) => void;
  replaceLines: (lines: Array<Omit<CartLine, 'id'>>) => void;
  removeLine: (id: string) => void;
  clear: () => void;
}
const CartContext = createContext<CartContextValue | null>(null);
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('fatu-cart-v1');
      if (saved) setLines(JSON.parse(saved));
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem('fatu-cart-v1', JSON.stringify(lines));
  }, [lines]);
  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      addLine(line) {
        const id = `${line.productSlug}:${line.tier}:${line.traySize}:${line.selectedProteins.join('-')}`;
        setLines((current) => {
          const match = current.find((item) => item.id === id);
          return match
            ? current.map((item) =>
                item.id === id ? { ...item, quantity: item.quantity + line.quantity } : item,
              )
            : [...current, { ...line, id }];
        });
      },
      replaceLines(next) {
        setLines(
          next.map((line) => ({
            ...line,
            id: `${line.productSlug}:${line.tier}:${line.traySize}:${line.selectedProteins.join('-')}`,
          })),
        );
      },
      removeLine(id) {
        setLines((current) => current.filter((item) => item.id !== id));
      },
      clear() {
        setLines([]);
      },
    }),
    [lines],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}
