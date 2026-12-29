/**
 * Где на экране свободно. Верхние панели и кнопки сами сообщают свои размеры,
 * а метка цели и сообщения держатся между ними.
 */
export const hudLayout = {
  /** Нижний край верхних панелей и верхний край нижних кнопок, px от верха экрана. */
  top: 150,
  bottom: 600,
};

/** Экран на боку: сообщения и задача встают между левой и правой колонкой. */
export const WIDE = '@media (orientation: landscape)';
/** Телефон на боку: места по высоте мало. */
export const LOW = '@media (max-height: 500px) and (orientation: landscape)';
/** Узкий телефон стоя. */
export const NARROW = '@media (max-width: 380px) and (orientation: portrait)';
/** Совсем узкий экран, например сложенный телефон. */
export const TINY = '@media (max-width: 319px)';
/** Невысокий телефон стоя, например iPhone SE. */
export const SHORT = '@media (max-height: 640px) and (orientation: portrait)';
