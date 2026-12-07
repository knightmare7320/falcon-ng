import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { faAnglesLeft, faAngleLeft, faAngleRight, faAnglesRight } from '@fortawesome/free-solid-svg-icons'
import "./PageNumber.css"

// These are defined at module level on purpose. A component created inside another
// component's render is a new component type on every render, so React discards
// and rebuilds its DOM each time, and keyboard focus is lost on every page change.

function IconButton({ label, icon, disabled, onClick }: {
  label: string,
  icon: IconDefinition,
  disabled: boolean,
  onClick: () => void,
}) {
  return <button aria-label={label} disabled={disabled} onClick={onClick}>
    <FontAwesomeIcon icon={icon} />
  </button>;
}

function NumberButton({ pageIdx, pageNumber, gotoPage }: {
  pageIdx: number,
  pageNumber: number,
  gotoPage: (pageNumber: number) => void,
}) {
  const selected = pageIdx === pageNumber;
  return <button
    disabled={selected}
    onClick={() => gotoPage(pageIdx)}
    className={selected ? 'selected' : undefined}
    aria-current={selected ? 'page' : undefined}
  >{pageIdx}</button>;
}

function SpacerButton() {
  return <button disabled className="spacer">...</button>;
}

/**
 * The page numbers to show: the first (or last) five at either end, otherwise the
 * current page and two either side. Each run of hidden pages becomes one "..." gap.
 */
function pageButtons(pageNumber: number, pageCount: number, gotoPage: (pageNumber: number) => void) {
  const out = [];
  let prevDots = false;
  for (let pageIdx = 1; pageIdx <= pageCount; pageIdx++) {
    if ( (pageNumber < 3 && pageIdx <= 5) ||
         (pageNumber > pageCount - 3) && (pageIdx > pageCount - 5) ||
         (Math.abs(pageIdx - pageNumber) < 3)
    ) {
      prevDots = false;
      out.push(<NumberButton key={pageIdx} pageIdx={pageIdx} pageNumber={pageNumber} gotoPage={gotoPage} />);
    } else if (!prevDots) {
      prevDots = true;
      out.push(<SpacerButton key={pageIdx} />);
    }
  }
  return out;
}

export default function PageNumber(
  { pageNumber,
    pageCount,
    onPageChange:gotoPage
  }: {
    pageNumber: number,
    pageCount: number,
    onPageChange: (pageNumber: number) => void,
  }
) {
  return <>
    <label>
      Page Number:
    </label>
    <div className="pageControls__btn-group">
      <IconButton label="First page" icon={faAnglesLeft} disabled={pageNumber === 1} onClick={() => gotoPage(1)} />
      <IconButton label="Previous page" icon={faAngleLeft} disabled={pageNumber === 1} onClick={() => gotoPage(pageNumber - 1)} />
      {pageButtons(pageNumber, pageCount, gotoPage)}
      <IconButton label="Next page" icon={faAngleRight} disabled={pageNumber === pageCount} onClick={() => gotoPage(pageNumber + 1)} />
      <IconButton label="Last page" icon={faAnglesRight} disabled={pageNumber === pageCount} onClick={() => gotoPage(pageCount)} />
    </div>
  </>;
}
