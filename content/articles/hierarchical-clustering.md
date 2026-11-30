# Hierarchical Clustering

## Description

Agglomerative hierarchical clustering begins with each observation in its own cluster. It repeatedly merges the closest pair of clusters until all observations are joined. A dendrogram shows which clusters merged and at what dissimilarity. Cutting it at a chosen height gives a partition.

You choose both the distance between observations and the linkage between clusters. **Single linkage** uses the smallest distance across two clusters. **Complete linkage** uses the largest. **Average linkage** uses the mean of all cross-cluster distances.

## Example

Imagine four observations located at 0, 1, 3, and 8 on a number line. The first merge joins 0 and 1 because their distance is 1. The dissimilarity between that new cluster and the observation at 3 depends on linkage:

- Single linkage uses the smaller of 3 and 2, which is **2**.
- Complete linkage uses the larger distance, which is **3**.
- Average linkage takes the mean of the two distances, which is **2.5**.

With average linkage, the next merge joins 3 to the cluster containing 0 and 1. Cutting the dendrogram at height 4 gives two groups: {0, 1, 3} and {8}.

## Limitations

- Results can change when you standardize features, choose another distance, or switch linkage.
- Single linkage can join large groups through a chain of nearby observations.
- A dendrogram always shows a hierarchy, even when there are no clear natural groups.

## Related articles

- [Principal Component Analysis](?article=principal-component-analysis) for inspecting major directions of variation before clustering.
