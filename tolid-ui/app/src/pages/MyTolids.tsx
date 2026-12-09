/*
SPDX-FileCopyrightText: 2024 Genome Research Ltd.

SPDX-License-Identifier: MIT
*/

import {
  Button,
  FormAllInOne,
  Modal,
  PopUpMessage,
  RemoteTable,
  StatusMessage,
  Widgets,
  env,
  httpClient,
  useZone,
  TsDataSource,
  TMessageType,
} from '@tol/tol-ui';
import { useState } from 'react';
import { Schema } from "rsuite";
import { DetailAttribute, SubspeciesCellRenderer, TolidStatus } from "../components";
import { REQUEST_FORM_CONFIG } from "../config";
import type { IRequestFormData } from "../interfaces";


function MyTolids() {
  const user = localStorage.getItem('user') || '{}';
  const userId = JSON.parse(user).id;
  const [requestedTaxonomyId, setRequestedTaxonomyId] = useState("");
  const [specimenId, setSpecimenId] = useState("");

  const [speciesTaxonomyId, setSpeciesTaxonomyId] = useState("");
  const [speciesName, setSpeciesName] = useState("");

  const [open, setOpen] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(false);
  const [requestFormKey, setRequestFormKey] = useState(0);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const { StringType } = Schema.Types;
  const REQUEST_FORM_MODEL = Schema.Model({
    requestedTaxonomyId: StringType().isRequired("This field is required"),
    specimenId: StringType().isRequired("This field is required"),
  });

  const clearAll = () => {
    setRequestedTaxonomyId("");
    setSpecimenId("");
    setSpeciesTaxonomyId("");
    setSpeciesName("");
    setRequestFormKey((key) => key + 1);
  }

  const openModal = () => {
    setOpen(true);
  };

  const getTolidTaxonInfo = (requestedId: string) => {
    setSpeciesTaxonomyId("");
    setSpeciesName("");
    httpClient().get('/species/' + requestedId, {})
    .then((res: any) => {
      const data = res.data.data;
      setSpeciesTaxonomyId(data?.id || '');
      setSpeciesName(data?.attributes?.name || '');
      openModal();
    }).catch(() => {
      getGoatTaxonInfo(requestedId);
    });
  };

  const getGoatTaxonInfo = (requestedId: string) => {
    let newSpeciesTaxonomyId = "";
    httpClient().get(
      env.QUASAR_BASE.url + env.QUASAR_BASE.apiPath + env.QUASAR_BASE.apiDataPath
      + '/goat/taxon/' + requestedId,
      {}
    )
    .then((res: any) => {
      const relationships = res.data.data.relationships;
      newSpeciesTaxonomyId = relationships?.species?.data?.id || '';
      setSpeciesTaxonomyId(newSpeciesTaxonomyId);
      setSpeciesName(relationships?.species?.data?.attributes?.scientific_name || '');
    })
    .catch(() => {})
    .finally(() => {
      if (newSpeciesTaxonomyId === "") {
        PopUpMessage({
          type: "error",
          message: "The Taxonomy ID cannot be found in GoaT or is above species level",
        })
      } else {
        openModal();
      }
    });
  }

  const saveRequest = () => {
    setOpen(false);
    clearAll();
    const json = {
      species_id: speciesTaxonomyId,
      requested_taxonomy_id: requestedTaxonomyId,
      species_name: speciesName,
      specimen_id: specimenId,
    }
    httpClient().post('/request/create', [json], {
    }).then((res: any) => {
      if (res.status === 200) {
        PopUpMessage({
          type: "success",
          message: "ToLID request submitted successfully",
        })
        setForceUpdate(!forceUpdate);
      }
    }).catch((error: any) => {
      console.error(error.message);
      PopUpMessage({
        type: "error",
        message: error.response?.data?.errors?.[0]?.detail ?? 'An error occured. Please try again later.',
      })
    });
  }

  const requestButton = (
    <Button type="success" onClick={saveRequest} icon="arrow-right"/>
  );

  const createRequest = (
    <div>
      <h2 className="sub-heading">Request a ToLID</h2>
      <FormAllInOne
        key={requestFormKey}
        formConfig={REQUEST_FORM_CONFIG(hasUnsavedChanges)}
        model={REQUEST_FORM_MODEL}
        onUnsavedChanges={(hasChanges: boolean) => setHasUnsavedChanges(hasChanges)}
        onValidate={() => null}
        onSubmit={(formData, isValid) => {
          if (!isValid) {
            return;
          }
          const data = formData as IRequestFormData;
          setRequestedTaxonomyId(data.requestedTaxonomyId);
          setSpecimenId(data.specimenId);
          getTolidTaxonInfo(data.requestedTaxonomyId);
        }}
      />
      <Modal
        size='md'
        open={open}
        setOpen={setOpen}
        actionButton={requestButton}
      >
        <h2>Confirm ToLID Request</h2>
        <>{requestedTaxonomyId !== speciesTaxonomyId &&
          <StatusMessage
            status={"warning" as TMessageType}
            message={"The requested Taxonomy ID is not species level. The generated ToLID will be for the species: " + speciesName}
          />
        }</>
        <h5 style={{marginTop: 12, marginBottom: 10}}>Are you sure you want to request a ToLID for the following species?</h5>
        <p><strong>Requested Taxonomy ID: </strong><span className='request-value'>{requestedTaxonomyId}</span></p>
        <p><strong>Species Level Taxonomy ID: </strong><span className="request-value">{speciesTaxonomyId}</span></p>
        <p><strong>Species Level Scientific Name: </strong><span className="request-value">{speciesName}</span></p>
        <p><strong>Specimen ID: </strong><span className="request-value">{specimenId}</span></p>
      </Modal>
    </div>
  );

  const specimenZone = useZone({
    objectType: 'specimen',
    dataSource: new TsDataSource(),
    components: [
      {
        id: 'my-tolids',
        filter: {
          and_: {
            'user.id': {
              eq: {
                value: userId
              }
            }
          }
        }
      }
    ],
  });

  const myTolids = (
    <div>
      <h2 className="sub-heading">My ToLIDs</h2>
      <RemoteTable
        id="my-tolids"
        noConfigModal
        noDownload
        height={400}
        cellRenderers={{
          subspeciesCellRenderer: SubspeciesCellRenderer,
        }}
        fields={{
          data: {
            'id': {
              rename: 'ToLID'
            },
            'specimen_id': {},
            'species.name': {
              rename: 'Species',
              cellRenderer: 'relationship'
            },
            'species.id': {
              rename: 'Taxon ID',
              cellRenderer: {
                type: "subspeciesCellRenderer",
                props: {
                  taxonId: "${id}",
                  requestedTaxonId: "${~requested_taxonomy_id}"
                }
              }
            },
            created_at: {}
          },
          order: {
            active: [
              'id',
              'specimen_id',
              'species.name',
              'species.id',
              'created_at'
            ]
          }
        }}
        {...specimenZone}
      />
    </div>
  );

  const requestsZone = useZone({
    objectType: 'request',
    dataSource: new TsDataSource(),
    components: [
      {
        id: 'my-requests',
        filter: {
          and_: {
            'user.id': {
              eq: {
                value: userId
              }
            }
          }
        }
      }
    ],
  });

  const myRequests = (
    <div>
      <h2 className="sub-heading">My Requests</h2>
      <RemoteTable
        id="my-request"
        noDownload
        height={400}
        defaultSort="created_at"
        forceUpdate={forceUpdate}
        cellRenderers={{
          tolidStatus: TolidStatus,
          detailAttribute: DetailAttribute,
        }}
        fields={{
          data: {
            status: {
              cellRenderer: {
                type: "tolidStatus",
                props: {
                  status: "${status}",
                  reason: "${reason}"
                }
              },
            },
            species_id: {
              rename: "Taxon ID"
            },
            "user.name": {  // Not used
              rename: "Scientific Name",
              cellRenderer: {
                type: "detailAttribute",
                props: {
                  id: "${~species_id}",
                  endpoint: 'taxon',
                  attribute: 'scientific_name'
                }
              },
              sort: false,
              filter: false
            },
            requested_taxonomy_id: {
              rename: "Requested Taxon ID"
            },
            "user.id": {  // Not needed
              rename: "Requested Scientific Name",
              cellRenderer: {
                type: "detailAttribute",
                props: {
                  id: "${~requested_taxonomy_id}",
                  endpoint: 'taxon',
                  attribute: 'scientific_name'
                }
              },
              sort: false,
              filter: false
            },
            confirmation_name: {
              rename: "Name Confirmation",
              sort: false
            },
            specimen_id: {
              rename: "Specimen ID",
              sort: false
            },
            created_at: {}
          },
          order: {
            active: [
              'status',
              'species_id',
              'user.name',
              'requested_taxonomy_id',
              'user.id',
              'confirmation_name',
              'specimen_id',
              'created_at'
            ]
          }
        }}
        {...requestsZone}
      />
    </div>
  );

  const components = [
    {
      component: createRequest,
      type: 'full'
    },
    {
      component: myTolids,
      type: 'full'
    },
    {
      component: myRequests,
      type: 'full'
    }
  ];

  return (
    <div className="profile">
      <Widgets
        components={components}
      />
    </div>
  );
}

export default MyTolids;
