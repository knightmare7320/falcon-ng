import { Link } from "react-router-dom"
import { useSelector } from 'react-redux';
import { RootState } from '../../store';

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faHome, faCaretRight } from "@fortawesome/free-solid-svg-icons";

import styles from "./Breadcrumbs.module.css";

export default function Breadcrumbs({regionId, l4MarketId, l5MarketId, orgClusterId, cascadeCode}:
  { regionId?:number,
    l4MarketId?:number,
    l5MarketId?:number,
    orgClusterId?:number,
    cascadeCode?:string,
  }) {
  const uiState = useSelector((state: RootState) => state.ui);

  const content = [];

  // Only a child id may be given (a site page passes just its cluster). Each level that
  // is found fills in its parent for the next one. These are local copies: props are
  // read-only, and reassigning them is a bug waiting to happen.
  let resolvedL5Id = l5MarketId;
  let resolvedL4Id = l4MarketId;
  let resolvedRegionId = regionId;

  if (cascadeCode) {
    content.unshift(<li key={"breadcrumb-x"}><FontAwesomeIcon icon={faCaretRight} /> {cascadeCode}</li>);
  }

  if (orgClusterId) {
    const item = uiState.orgClusters.find(orgCluster => orgClusterId === orgCluster.id);
    if (item) {
      if (cascadeCode) {
        content.unshift(<li key={"breadcrumb-0"}> <FontAwesomeIcon icon={faCaretRight} /> <Link to={`/browse/orgCluster/${orgClusterId}`}>{item.name}</Link></li>);
      } else {
        content.unshift(<li key={"breadcrumb-0"}> <FontAwesomeIcon icon={faCaretRight} /> {item.name} </li>);
      }
      resolvedL5Id = resolvedL5Id || item.parentId;
    }
  }

  if (resolvedL5Id) {
    const item = uiState.l5Markets.find(l5Market => resolvedL5Id === l5Market.id);
    if (item) {
      if (orgClusterId) {
        content.unshift(<li key={"breadcrumb-1"}> <FontAwesomeIcon icon={faCaretRight} /> <Link to={`/browse/l5Market/${resolvedL5Id}`}>{item.name}</Link></li>);
      } else {
        content.unshift(<li key={"breadcrumb-1"}> <FontAwesomeIcon icon={faCaretRight} /> {item.name} </li>);
      }
      resolvedL4Id = resolvedL4Id || item.parentId;
    }
  }

  if (resolvedL4Id) {
    const item = uiState.l4Markets.find(l4Market => resolvedL4Id === l4Market.id);
    if (item) {
      if (resolvedL5Id) {
        content.unshift(<li key={"breadcrumb-2"}> <FontAwesomeIcon icon={faCaretRight} /> <Link to={`/browse/l4Market/${resolvedL4Id}`}>{item.name}</Link></li>);
      } else {
        content.unshift(<li key={"breadcrumb-2"}> <FontAwesomeIcon icon={faCaretRight} /> {item.name} </li>);
      }
      resolvedRegionId = resolvedRegionId || item.parentId;
    }
  }

  if (resolvedRegionId) {
    const item = uiState.regions.find(region => resolvedRegionId === region.id);
    if (item) {
      if (resolvedL4Id) {
        content.unshift(<li key={"breadcrumb-3"}> <FontAwesomeIcon icon={faCaretRight} /> <Link to={`/browse/region/${resolvedRegionId}`}>{item.name}</Link></li>);
      } else {
        content.unshift(<li key={"breadcrumb-3"}> <FontAwesomeIcon icon={faCaretRight} /> {item.name} </li>);
      }
    }
  }

  if (resolvedRegionId) {
    content.unshift(<li key={"breadcrumb-4"}><Link to="/browse"><FontAwesomeIcon icon={faHome} /></Link></li>);
  } else {
    content.unshift(<li key={"breadcrumb-4"}><FontAwesomeIcon key={"breadcrumb-4"} icon={faHome} /></li>);
  }

  return <div className={styles.breadcrumbs}>
    <ol>{ content }</ol>
  </div>
}
