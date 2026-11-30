# Linear Regression

## Description

Linear regression describes how the average value of a numerical outcome changes with one or more predictors. Ordinary least squares fits the coefficients by minimizing the sum of squared residuals. A residual is the observed value minus the model’s prediction.

With several predictors, a slope estimates the change in the predicted outcome for a one-unit increase in that predictor, holding the other predictors fixed. That interpretation describes an association unless the study design and assumptions support a causal claim.

## Example

Suppose a model predicts commute time from distance and the number of transfers:

`Predicted minutes = 6 + 2.5 × distance in miles + 8 × transfers`

For a 10-mile trip with one transfer, the prediction is 39 minutes. If the actual trip took 44 minutes, the residual is 5 minutes. The distance coefficient means that, for trips with the same number of transfers, each extra mile adds 2.5 minutes to the prediction.

## Limitations

- Strong curvature in a residual plot suggests the model is missing a pattern.
- A few unusual observations can substantially affect the fitted line.
- Predictions can become unreliable outside the range of the training data.

## Related articles

- [Logistic Regression](?article=logistic-regression) for a binary outcome.
- [Lasso Regression](?article=lasso-regression) for a linear model with a coefficient penalty.
