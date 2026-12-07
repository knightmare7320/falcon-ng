import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PageNumber from './PageNumber';

// n-th element from the end (Array.prototype.at is newer than this project's ES2020 target)
const fromEnd = <T,>(items: T[], n: number): T => items[items.length - n];

// The pager's buttons, in DOM order: first, back, the page numbers and "..." gaps, next, last.
function buttons(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button')).map((b) => ({
    text: b.textContent?.trim() ?? '',
    disabled: b.disabled,
    selected: b.classList.contains('selected'),
    el: b,
  }));
}
const labels = (container: HTMLElement) => buttons(container).map((b) => b.text);
// Text of just the page-number and gap buttons (the four icon buttons have no text).
const middle = (container: HTMLElement) => labels(container).slice(2, -2);

function renderPager(pageNumber: number, pageCount: number, onPageChange = vi.fn()) {
  return { onPageChange, ...render(<PageNumber pageNumber={pageNumber} pageCount={pageCount} onPageChange={onPageChange} />) };
}

describe('PageNumber: which buttons appear', () => {
  it('shows every page when there are few', () => {
    const { container } = renderPager(1, 4);
    expect(middle(container)).toEqual(['1', '2', '3', '4']);
  });

  it('near the start: pages 1 to 5, then one gap', () => {
    expect(middle(renderPager(1, 20).container)).toEqual(['1', '2', '3', '4', '5', '...']);
    expect(middle(renderPager(2, 20).container)).toEqual(['1', '2', '3', '4', '5', '...']);
  });

  it('in the middle: a gap, the current page and two either side, a gap', () => {
    expect(middle(renderPager(10, 20).container)).toEqual(['...', '8', '9', '10', '11', '12', '...']);
  });

  it('near the end: a gap, then the last five pages', () => {
    expect(middle(renderPager(20, 20).container)).toEqual(['...', '16', '17', '18', '19', '20']);
    expect(middle(renderPager(19, 20).container)).toEqual(['...', '16', '17', '18', '19', '20']);
  });

  it('a run of hidden pages is one gap, not many', () => {
    const gaps = middle(renderPager(10, 50).container).filter((t) => t === '...');
    expect(gaps).toHaveLength(2);
  });

  it('has the four icon buttons around the numbers', () => {
    const all = labels(renderPager(10, 20).container);
    expect(all.slice(0, 2)).toEqual(['', '']);
    expect(all.slice(-2)).toEqual(['', '']);
  });
});

describe('PageNumber: state of the buttons', () => {
  it('first page: first and back are disabled, next and last are not', () => {
    const b = buttons(renderPager(1, 10).container);
    expect([b[0].disabled, b[1].disabled]).toEqual([true, true]);
    expect([fromEnd(b, 2).disabled, fromEnd(b, 1).disabled]).toEqual([false, false]);
  });

  it('last page: next and last are disabled, first and back are not', () => {
    const b = buttons(renderPager(10, 10).container);
    expect([b[0].disabled, b[1].disabled]).toEqual([false, false]);
    expect([fromEnd(b, 2).disabled, fromEnd(b, 1).disabled]).toEqual([true, true]);
  });

  it('marks only the current page as selected, and disables it', () => {
    const b = buttons(renderPager(3, 10).container);
    const selected = b.filter((x) => x.selected);
    expect(selected.map((x) => x.text)).toEqual(['3']);
    expect(selected[0].disabled).toBe(true);
  });

  it('the "..." gap button is disabled', () => {
    const gap = buttons(renderPager(10, 20).container).find((x) => x.text === '...')!;
    expect(gap.disabled).toBe(true);
  });
});

describe('PageNumber: clicking', () => {
  it('a page number goes to that page', async () => {
    const { container, onPageChange } = renderPager(10, 20);
    await userEvent.click(buttons(container).find((b) => b.text === '12')!.el);
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(12);
  });

  it('first, back, next and last go to 1, the previous, the next and the final page', async () => {
    const { container, onPageChange } = renderPager(10, 20);
    const all = buttons(container);
    await userEvent.click(all[0].el);
    await userEvent.click(all[1].el);
    await userEvent.click(fromEnd(all, 2).el);
    await userEvent.click(fromEnd(all, 1).el);
    expect(onPageChange.mock.calls.map((c) => c[0])).toEqual([1, 9, 11, 20]);
  });

  it('the current page and disabled buttons do nothing', async () => {
    const { container, onPageChange } = renderPager(1, 5);
    const all = buttons(container);
    await userEvent.click(all[0].el);
    await userEvent.click(all.find((b) => b.selected)!.el);
    expect(onPageChange).not.toHaveBeenCalled();
  });
});

// The pager used to define its buttons inside its own render, so every render made
// brand-new component types and React threw the old buttons away and built new ones.
// Anything that depended on the DOM element surviving, such as keyboard focus, was lost.
describe('PageNumber: keeps its buttons when the page changes', () => {
  function Harness() {
    const [page, setPage] = useState(5);
    return <PageNumber pageNumber={page} pageCount={20} onPageChange={setPage} />;
  }

  it('keyboard focus stays on the Next button after you press it', async () => {
    const { container } = render(<Harness />);
    const next = fromEnd(buttons(container), 2).el;
    await userEvent.click(next);
    expect(buttons(container).find((b) => b.selected)!.text).toBe('6'); // it did go to page 6
    expect(document.activeElement).toBe(fromEnd(buttons(container), 2).el);
  });

  it('the same DOM element is reused for the Next button across renders', async () => {
    const { container } = render(<Harness />);
    const before = fromEnd(buttons(container), 2).el;
    await userEvent.click(before);
    expect(fromEnd(buttons(container), 2).el).toBe(before);
  });
});

// The four arrow buttons only had icons, so a screen reader announced nothing useful.
describe('PageNumber: accessible names', () => {
  it('the arrow buttons say what they do', () => {
    renderPager(5, 10);
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('they can be found, and used, by name', async () => {
    const { onPageChange } = renderPager(5, 10);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Last page' }));
    expect(onPageChange.mock.calls.map((c) => c[0])).toEqual([6, 10]);
  });

  it('only the current page is marked aria-current', () => {
    const { container } = renderPager(5, 10);
    const current = Array.from(container.querySelectorAll('[aria-current="page"]'));
    expect(current.map((e) => e.textContent)).toEqual(['5']);
  });
});
