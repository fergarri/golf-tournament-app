import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from './ui/button';
import { Select } from './ui/select';

const navButtonClass = 'size-12 border-pencil-soft text-pencil hover:bg-mist lg:size-10 [&_svg]:size-5';

const DEFAULT_PAGE_SIZES = [10, 25, 50];

interface PaginationProps {
  page: number;
  pageSize: number;
  totalPages: number;
  totalElements: number;
  disabled?: boolean;
  pageSizes?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const Pagination = ({
  page,
  pageSize,
  totalPages,
  totalElements,
  disabled = false,
  pageSizes = DEFAULT_PAGE_SIZES,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) => {
  const safeTotalPages = Math.max(totalPages, 1);
  const currentPage = totalElements === 0 ? 1 : page + 1;
  const from = totalElements === 0 ? 0 : page * pageSize + 1;
  const to = totalElements === 0 ? 0 : Math.min(page * pageSize + pageSize, totalElements);
  const showFirstPage = totalElements > 0 && page > 0;
  const showLastPage = totalElements > 0 && totalPages > 0 && page < totalPages - 1;

  return (
    <div className="mt-4 grid grid-cols-2 items-center gap-x-4 gap-y-3 text-base text-pencil-soft lg:grid-cols-[1fr_auto_1fr]">
      <span className="tabular-nums">
        {totalElements === 0 ? '0 torneos' : `${from}–${to} de ${totalElements}`}
      </span>

      <div className="order-first col-span-2 flex items-center justify-between gap-1.5 lg:order-none lg:col-span-1 lg:justify-center">
        {showFirstPage && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={navButtonClass}
            onClick={() => onPageChange(0)}
            disabled={disabled}
            aria-label="Primera página"
          >
            <ChevronsLeft />
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={navButtonClass}
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page <= 0 || totalElements === 0}
          aria-label="Página anterior"
        >
          <ChevronLeft />
        </Button>
        <span className="px-2 text-center tabular-nums text-pencil">
          Página {currentPage} de {totalElements === 0 ? 1 : safeTotalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={navButtonClass}
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page >= totalPages - 1 || totalElements === 0}
          aria-label="Página siguiente"
        >
          <ChevronRight />
        </Button>
        {showLastPage && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={navButtonClass}
            onClick={() => onPageChange(totalPages - 1)}
            disabled={disabled}
            aria-label="Última página"
          >
            <ChevronsRight />
          </Button>
        )}
      </div>

      <label className="flex items-center gap-2 justify-self-end">
        Mostrar
        <Select
          className="h-12 w-auto border-pencil-soft bg-white text-base text-pencil lg:h-10"
          value={pageSize}
          disabled={disabled}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          aria-label="Cantidad de torneos por página"
        >
          {pageSizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
};

export default Pagination;
