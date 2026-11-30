import { dishes } from '@/lib/catalog-data';
export function mapReorderLines(lines: any[]) {
  return lines.map((line) => {
    const dish = dishes.find((item) => item.slug === line.productSlug);
    return {
      productSlug: line.productSlug,
      name: dish?.name ?? line.productSlug,
      imageUrl: dish?.imageUrl ?? '',
      tier: line.tier,
      traySize: line.traySize,
      quantity: line.quantity,
      selectedProteins: line.selectedProteins,
    };
  });
}
export function saveReorderNotice(data: any) {
  sessionStorage.setItem(
    'fatu-reorder-notice',
    JSON.stringify({
      sourceOrderNumber: data.sourceOrderNumber,
      message: data.message,
      validationErrors: data.validationErrors ?? [],
    }),
  );
}
