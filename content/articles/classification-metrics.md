# Classification Metrics

## Description

A confusion matrix compares predicted classes with observed classes. For a chosen positive class and prediction threshold, it counts true positives, false positives, true negatives, and false negatives. These counts answer different questions about model performance.

- **Accuracy** measures the fraction of all predictions that were correct.
- **Precision** measures the fraction of positive predictions that were correct.
- **Recall** measures the fraction of actual positives that the model detected.
- **F1** is the harmonic mean of precision and recall.

## Example

Of 1,000 transactions, 50 are fraudulent. A model flags 40 transactions, including 30 fraudulent ones. It has 30 true positives, 10 false positives, 20 false negatives, and 940 true negatives.

- Accuracy is 970 / 1,000 = **97%**.
- Precision is 30 / 40 = **75%**.
- Recall is 30 / 50 = **60%**.
- F1 is 2 × 30 / (2 × 30 + 10 + 20) ≈ **0.67**.

A model that flags nothing would still reach 95% accuracy while detecting zero fraud. If more alerts can be reviewed, consider a lower threshold and measure how recall and false alarms change.

## Limitations

- These scores depend on the threshold and which class is called positive.
- Precision can change when the positive class becomes more or less common.
- F1 combines precision and recall without accounting for the actual costs of missed cases and false alarms.

## Related articles

- [Logistic Regression](?article=logistic-regression) for a model that produces probabilities.
- [Cross-Validation](?article=cross-validation) for comparing models across held-out folds.
