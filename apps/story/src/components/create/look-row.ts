/** The place of Font, Style and Pace in their row: side by side while closed; an open one has a row of its own, first in a wide window. Order by CSS only, so nothing is mounted anew. */
export const lookRowPlace = (isOpen: boolean): string => (isOpen ? 'basis-full lg:order-first' : 'flex-1 basis-[300px]');
