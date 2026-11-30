# Data Leakage

## Description

Data leakage occurs when information unavailable at prediction time, or reserved for evaluation, influences how a model is built. It can inflate measured performance and make a model look better than it will be in use.

To check a feature for leakage, define when the prediction will run. Then ask whether the feature can be computed at that moment using the information available to the deployed model.

## Example

An analyst wants to predict on June 1 which subscribers will cancel in June. A feature called “number of support tickets this month” is calculated from the full June dataset. That total includes tickets opened after June 1, so the model would see information that it could not use when producing the prediction.

A usable alternative is the number of tickets filed during May. Build the historical dataset by applying the same cutoff rule to each prediction date.

## Limitations

- A column name alone may hide leakage. Check how values are calculated and when they are recorded.
- Removing a single feature will not fix evaluation leakage caused by preprocessing the whole dataset or by overlapping groups across splits.
- Eliminating leakage makes the evaluation more credible. Performance can still decline if future data differs from training data.

## Related articles

- [Cross-Validation](?article=cross-validation) for splitting and preprocessing.
- [Classification Metrics](?article=classification-metrics) for interpreting the resulting scores.
