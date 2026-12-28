export function debounce(callback, delay) {
  // TODO: сохраните timeoutId в замыкании.
  // Каждый новый вызов должен отменять предыдущий setTimeout().
  let timeoutId;

  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      callback(...args);
    }, delay);
  };
}
