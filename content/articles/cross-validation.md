# Cross-Validation

## Description

Cross-validation estimates how well a model generalizes by fitting and evaluating it on multiple splits of the available data. In k-fold cross-validation, divide the data into k folds. Fit on k − 1 folds and evaluate on the remaining fold. Repeat until each fold has served as the validation set, then summarize the scores.

Fit preprocessing steps such as imputation, scaling, and feature selection within each training fold. Apply those fitted steps to the corresponding validation fold.

## Example

You have 1,000 apartment listings and want to compare two rent prediction models. With five folds of 200 listings each, each run trains on 800 listings and evaluates on 200. Suppose one model’s five mean absolute errors are $190, $210, $200, $220, and $180. Its mean validation error is $200.

Use the same folds for the other model so both face the same validation cases. If you select a model using these scores and need a separate estimate of its performance, evaluate it on an untouched test set.

## Limitations

- Random folds can overstate performance if near-duplicate rows or records from the same person appear in both training and validation. Split by group when generalization to unseen groups matters.
- For forecasting, train on earlier observations and evaluate on later ones.
- Trying many configurations on the same folds can make the best reported validation score optimistic.

## Related articles

- [Data Leakage](?article=data-leakage) for mistakes that invalidate evaluation.
- [Lasso Regression](?article=lasso-regression) for an example of tuning a penalty.
