import { useRef } from "react";
import type { Post } from "@/lib/posts";

// Where the focus goes when a card or a button disappears, so a keyboard or screen reader
// user never falls back to the top of the page. visiblePosts is the list as shown, in order.
export function useListFocus(visiblePosts: readonly Post[]) {
  const listRef = useRef<HTMLUListElement>(null);
  const filterRef = useRef<HTMLSelectElement>(null);

  // The button that takes the focus on a card: Delete, or Undo while its delete waits.
  function cardButton(postId: number) {
    return listRef.current?.querySelector<HTMLButtonElement>(
      `[data-delete-id="${postId}"], [data-undo-id="${postId}"]`,
    );
  }

  function focusFilter() {
    filterRef.current?.focus();
  }

  // The card's button, or the filter when the card is hidden, such as when the filter changed
  // while the dialog was open.
  function focusCard(postId: number) {
    const button = cardButton(postId);
    if (button) button.focus();
    else focusFilter();
  }

  function hasFocus(postId: number) {
    const card = listRef.current?.querySelector(`[data-post-id="${postId}"]`);
    return card?.contains(document.activeElement) ?? false;
  }

  // For a card about to disappear: the next card takes the focus (the previous one for the
  // last card, the filter when no card is left). A keyboard user deleting several posts keeps
  // their place in the list.
  function focusNeighborOf(postId: number) {
    const index = visiblePosts.findIndex((post) => post.id === postId);
    const neighbor = index === -1 ? undefined : (visiblePosts[index + 1] ?? visiblePosts[index - 1]);
    if (neighbor) focusCard(neighbor.id);
    else focusFilter();
  }

  return { listRef, filterRef, focusCard, focusFilter, focusNeighborOf, hasFocus };
}
