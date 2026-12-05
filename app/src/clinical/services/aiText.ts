// Placeholders que los modelos devuelven en lugar de una sección vacía.

export function isEmptyPlaceholder(text: string): boolean {
  const s = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.\s]+$/, "")
    .trim();
  return (
    s === "" ||
    s === "null" ||
    s === "n/a" ||
    s === "no mencionado" ||
    s === "no mencionado en la consulta"
  );
}
