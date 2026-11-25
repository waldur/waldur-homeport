import { AnalysisComponent } from 'waldur-js-client';

import { findVolumeOwners } from '../topology/graph';

import {
  AnalysisData,
  getMissingPromiseNames,
  getSinglePoints,
  SinglePoint,
} from './availability';

/** A component row of the analysis, with the volume components folded in. */
export interface FoldedAnalysisComponent extends AnalysisComponent {
  /** The components holding this machine component's volumes. */
  volumes: AnalysisComponent[];
}

/**
 * Each component holding a machine's volumes, by name, with the name of that
 * machine component: the same detection the topology graph folds by. The
 * analysis names components in its lists, so the map is by name too.
 */
export const getVolumeOwnerNames = (
  components: AnalysisComponent[],
): Map<string, string> => {
  const byUuid = new Map(components.map((c) => [c.uuid, c.name]));
  const owners = findVolumeOwners(
    components.map(({ uuid, name, role }) => ({ key: uuid, name, role })),
  );
  return new Map(
    [...owners].map(([volume, owner]) => [
      byUuid.get(volume),
      byUuid.get(owner),
    ]),
  );
};

/**
 * Names with each volume component counted as its machine's: a machine and
 * its volumes both listed come out once, in the order first seen.
 */
export const foldNames = (names: string[], owners: Map<string, string>) => [
  ...new Set(names.map((name) => owners.get(name) ?? name)),
];

/**
 * Single points of failure with each volume component counted as its
 * machine's: one entry per machine, with the first reason given for it.
 */
const foldSinglePoints = (
  points: SinglePoint[],
  owners: Map<string, string>,
): SinglePoint[] => {
  const folded = new Map<string, SinglePoint>();
  points.forEach(({ name, reason }) => {
    const owner = owners.get(name) ?? name;
    if (!folded.has(owner)) folded.set(owner, { name: owner, reason });
  });
  return [...folded.values()];
};

/** The lists the summary cards count, with the volume components folded. */
export const summarizeAnalysis = (data: AnalysisData) => {
  const owners = getVolumeOwnerNames(data.components);
  return {
    sites: data.sites,
    withoutSite: foldNames(data.components_without_site, owners),
    singlePointsOfFailure: foldSinglePoints(getSinglePoints(data), owners),
    missingPromises: getMissingPromiseNames(data),
  };
};

/** The component rows, each volume component under its machine's row. */
export const foldAnalysisRows = (
  components: AnalysisComponent[],
): FoldedAnalysisComponent[] => {
  const owners = findVolumeOwners(
    components.map(({ uuid, name, role }) => ({ key: uuid, name, role })),
  );
  const volumes = new Map<string, AnalysisComponent[]>();
  components.forEach((component) => {
    const owner = owners.get(component.uuid);
    if (owner) {
      volumes.set(owner, [...(volumes.get(owner) || []), component]);
    }
  });
  return components
    .filter((component) => !owners.has(component.uuid))
    .map((component) => ({
      ...component,
      volumes: volumes.get(component.uuid) || [],
    }));
};
