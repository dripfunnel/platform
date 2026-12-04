-- The contract half of 0392 (DATA-MODEL §7.6): a version's lines are keyed by their answers, so other choices make a new line (#1903).
alter table cart_line drop constraint cart_line_pkey;
alter table cart_line add constraint cart_line_pkey primary key using index cart_line_line_key;
