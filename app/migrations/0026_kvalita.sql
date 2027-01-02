-- Kvalita služby za měsíc u každého zákazníka. Plnit ji bude propojení s BI.
CREATE TABLE quality (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, month TEXT NOT NULL,
  wait_hours REAL, delivery_hours REAL, delivery_p90 REAL, next_day REAL, pickup_on_time REAL, returned REAL, damaged REAL, claim_days REAL,
  PRIMARY KEY (company_id, month)
);
CREATE INDEX quality_month ON quality(month);
