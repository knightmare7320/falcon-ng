import { apiFetch } from "./api";
import { SearchResultsType } from "./search.model";

const API_URL = import.meta.env.VITE_REACT_APP_API_URL;

export async function fetchSearchData({ 
  searchString = '',
  pageNumber   = 1, 
  pageSize     = 10, 
}):Promise<SearchResultsType> {

  const url = API_URL + '/search?';

  const params = {
    q: searchString,
    pageNumber: pageNumber.toString(),
    pageSize: pageSize.toString(),
  };

  const response = await apiFetch(url + new URLSearchParams(params));

  if (!response.ok) {
    const info = await response.json();
    const error = new Error(info?.message || 'There has been an error.');
    throw error;
  }

  return await response.json();
}