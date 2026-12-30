
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount);
};

export const formatDate = (dateString: string): string => {
  // Financial dates represent calendar days, not UTC instants.
  const date = /^\d{4}-\d{2}-\d{2}/.test(dateString)
    ? new Date(`${dateString.slice(0, 10)}T12:00:00`)
    : new Date(dateString);
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};
