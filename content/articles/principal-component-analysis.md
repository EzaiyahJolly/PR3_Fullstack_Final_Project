# Principal Component Analysis

## Description

Principal component analysis (PCA) replaces a set of numerical variables with linear combinations called principal components. The first component captures the greatest possible variance after centering. Each later component captures as much of the remaining variance as possible while being orthogonal to the earlier components.

Consider standardizing variables when they use different units and you want them to start on comparable scales. If PCA is part of a prediction pipeline, fit its centering, scaling, and component directions using training data.

## Example

A retailer measures website sessions, pages viewed, and minutes spent for each customer. These features may all rise with engagement. After standardization, suppose the first component gives all three variables similar positive weights and explains 76% of the total standardized variance. It may be reasonable to describe that component as an overall engagement axis.

You could use the first two components to plot customers, then inspect their weights to interpret each axis. The 76% describes variance in the input features. It does not measure how accurately those components predict a business outcome.

## Limitations

- High-variance patterns can be irrelevant to the outcome you care about.
- Components can be difficult to interpret when many original variables contribute.
- Scaling choices and unusual observations can change the results substantially.

## Related articles

- [Hierarchical Clustering](?article=hierarchical-clustering) for grouping observations.
- [Data Leakage](?article=data-leakage) for fitting transformations before evaluation.
