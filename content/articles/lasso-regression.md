# Lasso Regression

## Description

Lasso regression fits a model with a penalty on the sum of the absolute values of its coefficients. In linear regression, it minimizes squared prediction error on the training data plus this penalty. The tuning parameter λ controls its strength. As the penalty increases, some coefficients can become exactly zero.

Since the penalty acts on coefficient size, put numerical predictors on comparable scales when appropriate. Estimate the scaling parameters from the training data and apply the same transformation to validation or test data.

## Example

Suppose you predict apartment rent from 30 features, including floor area, number of bedrooms, transit access, and several neighborhood measurements. Try a range of λ values using [cross-validation](?article=cross-validation). If two settings have similar validation error, you might choose the more strongly penalized model to get a smaller set of predictors.

If floor area and bedroom count carry similar information, the fitted model may keep floor area and set the bedroom coefficient to zero. That tells you how this model allocated predictive weight. It does not establish that bedroom count has no relationship with rent.

## Limitations

- Predictor selection can change across samples when inputs are strongly correlated.
- Too much regularization can remove useful signal and worsen predictions.
- Shrunk coefficients need care when the main goal is to estimate or interpret individual effects.

## Related articles

- [Linear Regression](?article=linear-regression) for the least-squares baseline.
- [Principal Component Analysis](?article=principal-component-analysis) for a different way to reduce the number of inputs.
